use std::collections::HashMap;
use std::fs::File;
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use std::thread;

pub type MediaRegistry = Arc<RwLock<HashMap<String, PathBuf>>>;

pub struct MediaServerHandle {
    pub port: u16,
    pub base_url: String,
    pub registry: MediaRegistry,
}

pub fn mime_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .as_deref()
    {
        Some("mp4") | Some("m4v") => "video/mp4",
        Some("webm") => "video/webm",
        Some("mkv") => "video/x-matroska",
        Some("mov") => "video/quicktime",
        Some("ogv") => "video/ogg",
        Some("avi") => "video/x-msvideo",
        _ => "application/octet-stream",
    }
}

/// Parses an HTTP `Range: bytes=...` header into an inclusive `(start, end)` byte span.
pub fn parse_range_header(header: &str, file_size: u64) -> Option<(u64, u64)> {
    if file_size == 0 {
        return None;
    }
    let trimmed = header.trim();
    let spec = trimmed.strip_prefix("bytes=")?;
    let first_range = spec.split(',').next()?.trim();
    let (start_str, end_str) = first_range.split_once('-')?;

    if start_str.is_empty() {
        // Suffix range: bytes=-500
        let suffix: u64 = end_str.trim().parse().ok()?;
        if suffix == 0 {
            return None;
        }
        let start = file_size.saturating_sub(suffix);
        return Some((start, file_size - 1));
    }

    let start: u64 = start_str.trim().parse().ok()?;
    if start >= file_size {
        return None;
    }

    let end = if end_str.trim().is_empty() {
        file_size - 1
    } else {
        let parsed_end: u64 = end_str.trim().parse().ok()?;
        parsed_end.min(file_size - 1)
    };

    if end < start {
        return None;
    }

    Some((start, end))
}

pub fn start_media_server() -> Result<MediaServerHandle, String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Failed to bind local Kino media server: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to read local server port: {e}"))?
        .port();

    let registry: MediaRegistry = Arc::new(RwLock::new(HashMap::new()));
    let registry_for_loop = Arc::clone(&registry);

    thread::spawn(move || {
        for incoming in listener.incoming() {
            let Ok(stream) = incoming else { continue };
            let reg = Arc::clone(&registry_for_loop);
            thread::spawn(move || {
                let _ = handle_connection(stream, reg);
            });
        }
    });

    Ok(MediaServerHandle {
        port,
        base_url: format!("http://127.0.0.1:{port}"),
        registry,
    })
}

fn write_simple_response(stream: &mut TcpStream, status: &str, body: &str) -> std::io::Result<()> {
    let response = format!(
        "HTTP/1.1 {status}\r\n\
         Content-Type: text/plain; charset=utf-8\r\n\
         Content-Length: {}\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n\
         Access-Control-Allow-Headers: Range\r\n\
         Connection: close\r\n\r\n\
         {body}",
        body.len()
    );
    stream.write_all(response.as_bytes())
}

fn handle_connection(mut stream: TcpStream, registry: MediaRegistry) -> std::io::Result<()> {
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line)? == 0 {
        return Ok(());
    }

    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let raw_target = parts.next().unwrap_or("/");
    let target_path = raw_target.split('?').next().unwrap_or("/");

    let mut range_header: Option<String> = None;
    loop {
        let mut line = String::new();
        let bytes = reader.read_line(&mut line)?;
        if bytes == 0 || line == "\r\n" || line == "\n" {
            break;
        }
        if let Some((name, val)) = line.split_once(':') {
            if name.trim().eq_ignore_ascii_case("range") {
                range_header = Some(val.trim().to_string());
            }
        }
    }

    if method.eq_ignore_ascii_case("OPTIONS") {
        let res = "HTTP/1.1 204 No Content\r\n\
                   Access-Control-Allow-Origin: *\r\n\
                   Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n\
                   Access-Control-Allow-Headers: Range\r\n\
                   Connection: close\r\n\r\n";
        return stream.write_all(res.as_bytes());
    }

    if target_path == "/health" {
        return write_simple_response(&mut stream, "200 OK", "ok");
    }

    let is_head = method.eq_ignore_ascii_case("HEAD");
    if !is_head && !method.eq_ignore_ascii_case("GET") {
        return write_simple_response(&mut stream, "405 Method Not Allowed", "Method Not Allowed");
    }

    let Some(video_id) = target_path.strip_prefix("/media/") else {
        return write_simple_response(&mut stream, "404 Not Found", "Not Found");
    };

    let file_path = {
        let Ok(guard) = registry.read() else {
            return write_simple_response(&mut stream, "500 Internal Server Error", "Lock error");
        };
        guard.get(video_id).cloned()
    };

    let Some(path) = file_path else {
        return write_simple_response(&mut stream, "404 Not Found", "Media not registered");
    };

    let mut file = match File::open(&path) {
        Ok(f) => f,
        Err(_) => return write_simple_response(&mut stream, "404 Not Found", "File missing"),
    };

    let file_size = match file.metadata() {
        Ok(m) => m.len(),
        Err(_) => {
            return write_simple_response(&mut stream, "500 Internal Server Error", "Metadata error")
        }
    };

    let mime = mime_for_path(&path);

    if let Some(range_val) = range_header {
        let Some((start, end)) = parse_range_header(&range_val, file_size) else {
            let res = format!(
                "HTTP/1.1 416 Range Not Satisfiable\r\n\
                 Content-Range: bytes */{file_size}\r\n\
                 Access-Control-Allow-Origin: *\r\n\
                 Connection: close\r\n\r\n"
            );
            return stream.write_all(res.as_bytes());
        };

        let content_len = end - start + 1;
        let headers = format!(
            "HTTP/1.1 206 Partial Content\r\n\
             Content-Type: {mime}\r\n\
             Accept-Ranges: bytes\r\n\
             Content-Range: bytes {start}-{end}/{file_size}\r\n\
             Content-Length: {content_len}\r\n\
             Access-Control-Allow-Origin: *\r\n\
             Cache-Control: no-cache\r\n\
             Connection: close\r\n\r\n"
        );
        stream.write_all(headers.as_bytes())?;

        if !is_head {
            file.seek(SeekFrom::Start(start))?;
            stream_bytes(&mut file, &mut stream, content_len)?;
        }
        return Ok(());
    }

    let headers = format!(
        "HTTP/1.1 200 OK\r\n\
         Content-Type: {mime}\r\n\
         Accept-Ranges: bytes\r\n\
         Content-Length: {file_size}\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Cache-Control: no-cache\r\n\
         Connection: close\r\n\r\n"
    );
    stream.write_all(headers.as_bytes())?;

    if !is_head {
        stream_bytes(&mut file, &mut stream, file_size)?;
    }

    Ok(())
}

fn stream_bytes(file: &mut File, stream: &mut TcpStream, mut remaining: u64) -> std::io::Result<()> {
    let mut buf = [0u8; 65_536];
    while remaining > 0 {
        let to_read = (buf.len() as u64).min(remaining) as usize;
        let read_now = file.read(&mut buf[..to_read])?;
        if read_now == 0 {
            break;
        }
        if let Err(err) = stream.write_all(&buf[..read_now]) {
            // Clients frequently abort range requests during video scrubbing
            if matches!(
                err.kind(),
                std::io::ErrorKind::BrokenPipe
                    | std::io::ErrorKind::ConnectionReset
                    | std::io::ErrorKind::ConnectionAborted
            ) {
                return Ok(());
            }
            return Err(err);
        }
        remaining -= read_now as u64;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_open_closed_and_suffix_byte_ranges() {
        assert_eq!(parse_range_header("bytes=0-", 1000), Some((0, 999)));
        assert_eq!(parse_range_header("bytes=100-199", 1000), Some((100, 199)));
        assert_eq!(parse_range_header("bytes=500-9999", 1000), Some((500, 999)));
        assert_eq!(parse_range_header("bytes=-250", 1000), Some((750, 999)));
        assert_eq!(parse_range_header("bytes=1000-1200", 1000), None);
        assert_eq!(parse_range_header("bytes=300-200", 1000), None);
    }

    #[test]
    fn maps_video_extensions_to_expected_mime_types() {
        assert_eq!(mime_for_path(Path::new("episode.mp4")), "video/mp4");
        assert_eq!(mime_for_path(Path::new("anime.MKV")), "video/x-matroska");
        assert_eq!(mime_for_path(Path::new("clip.webm")), "video/webm");
    }
}
