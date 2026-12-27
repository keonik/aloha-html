//! Transcodes each corpus page to UTF-8 once, so every parser is given the same text. The encoding
//! is chosen as a browser chooses it, using none of the parsers under test: byte order mark, HTTP
//! charset, `<meta>` prescan of the first 1024 bytes, then UTF-8 if valid, else `chardetng`.
use encoding_rs::{Encoding, UTF_16BE, UTF_16LE, UTF_8, WINDOWS_1252, X_USER_DEFINED};
use std::io::{BufRead, Write};

fn space(c: u8) -> bool {
    matches!(c, b'\t' | b'\n' | 0x0C | b'\r' | b' ')
}

/// The "get an attribute" step of the HTML standard's prescan.
fn attribute(b: &[u8], at: &mut usize) -> Option<(Vec<u8>, Vec<u8>)> {
    let get = |i: usize| b.get(i).copied();
    while get(*at).is_some_and(|c| space(c) || c == b'/') {
        *at += 1;
    }
    if get(*at).is_none_or(|c| c == b'>') {
        return None;
    }
    let (mut name, mut value) = (Vec::new(), Vec::new());
    loop {
        match get(*at)? {
            b'=' if !name.is_empty() => break,
            c if space(c) => {
                while get(*at).is_some_and(space) {
                    *at += 1;
                }
                if get(*at) != Some(b'=') {
                    return Some((name, value));
                }
                break;
            }
            b'/' | b'>' => return Some((name, value)),
            c => name.push(c.to_ascii_lowercase()),
        }
        *at += 1;
    }
    *at += 1;
    while get(*at).is_some_and(space) {
        *at += 1;
    }
    match get(*at)? {
        q @ (b'"' | b'\'') => loop {
            *at += 1;
            let c = get(*at)?;
            if c == q {
                *at += 1;
                return Some((name, value));
            }
            value.push(c.to_ascii_lowercase());
        },
        b'>' => return Some((name, value)),
        _ => {}
    }
    loop {
        let c = get(*at)?;
        if space(c) || c == b'>' {
            return Some((name, value));
        }
        value.push(c.to_ascii_lowercase());
        *at += 1;
    }
}

fn from_content(value: &[u8]) -> Option<&'static Encoding> {
    let mut rest = value;
    loop {
        let i = rest.windows(7).position(|w| w == b"charset")?;
        rest = &rest[i + 7..];
        let after = rest.trim_ascii_start();
        if let Some(v) = after.strip_prefix(b"=") {
            let v = v.trim_ascii_start();
            let label = match v.first()? {
                &q @ (b'"' | b'\'') => &v[1..1 + v[1..].iter().position(|&c| c == q)?],
                _ => v.split(|&c| space(c) || c == b';').next()?,
            };
            return Encoding::for_label(label);
        }
    }
}

fn prescan(b: &[u8]) -> Option<&'static Encoding> {
    let b = &b[..b.len().min(1024)];
    let mut i = 0;
    while i < b.len() {
        let rest = &b[i..];
        if rest.starts_with(b"<!--") {
            i += 2 + rest[2..].windows(3).position(|w| w == b"-->")? + 3;
            continue;
        }
        if rest.len() > 5 && rest[..5].eq_ignore_ascii_case(b"<meta") && (space(rest[5]) || rest[5] == b'/') {
            i += 5;
            let (mut seen, mut pragma, mut need, mut charset) = (Vec::new(), false, None, None);
            while let Some((name, value)) = attribute(b, &mut i) {
                if seen.contains(&name) {
                    continue;
                }
                match name.as_slice() {
                    b"http-equiv" => pragma |= value == b"content-type",
                    b"content" if charset.is_none() => {
                        charset = from_content(&value);
                        need = charset.map(|_| true);
                    }
                    b"charset" => {
                        charset = Encoding::for_label(&value);
                        need = Some(false);
                    }
                    _ => {}
                }
                seen.push(name);
            }
            if let (Some(need), Some(e)) = (need, charset) {
                if !need || pragma {
                    return Some(if e == UTF_16LE || e == UTF_16BE {
                        UTF_8
                    } else if e == X_USER_DEFINED {
                        WINDOWS_1252
                    } else {
                        e
                    });
                }
            }
        } else if rest.len() > 1 && rest[0] == b'<' && (rest[1].is_ascii_alphabetic() || (rest[1] == b'/' && rest.get(2).is_some_and(u8::is_ascii_alphabetic))) {
            while i < b.len() && !space(b[i]) && b[i] != b'>' {
                i += 1;
            }
            while attribute(b, &mut i).is_some() {}
        } else if rest.starts_with(b"<!") || rest.starts_with(b"</") || rest.starts_with(b"<?") {
            i += rest.iter().position(|&c| c == b'>')?;
        }
        i += 1;
    }
    None
}

fn http_charset(content_type: &str) -> Option<&'static Encoding> {
    content_type.split(';').skip(1).find_map(|p| {
        let (k, v) = p.split_once('=')?;
        k.trim().eq_ignore_ascii_case("charset").then(|| Encoding::for_label(v.trim().trim_matches(['"', '\'']).as_bytes()))?
    })
}

fn choose(bytes: &[u8], content_type: &str) -> (&'static Encoding, &'static str) {
    if let Some((e, _)) = Encoding::for_bom(bytes) {
        (e, "bom")
    } else if let Some(e) = http_charset(content_type) {
        (e, "http")
    } else if let Some(e) = prescan(bytes) {
        (e, "meta")
    } else if std::str::from_utf8(bytes).is_ok() {
        (UTF_8, "valid-utf8")
    } else {
        let mut d = chardetng::EncodingDetector::new(chardetng::Iso2022JpDetection::Deny);
        d.feed(bytes, true);
        (d.guess(None, chardetng::Utf8Detection::Allow), "detected")
    }
}

/// `prep MANIFEST RAW_DIR OUT_DIR ENCODINGS_OUT`
pub fn run(args: &[String]) {
    let manifest = std::io::BufReader::new(std::fs::File::open(&args[0]).unwrap());
    std::fs::create_dir_all(&args[2]).unwrap();
    let mut log = std::fs::File::create(&args[3]).unwrap();
    for line in manifest.lines() {
        let row: serde_json::Value = serde_json::from_str(&line.unwrap()).unwrap();
        let id = row["id"].as_str().unwrap();
        let bytes = std::fs::read(format!("{}/{id}.html", args[1])).unwrap();
        let (encoding, source) = choose(&bytes, row["content_type"].as_str().unwrap());
        // `decode` removes the byte order mark, whichever encoding it names
        let (text, used, errors) = encoding.decode(&bytes);
        std::fs::write(format!("{}/{id}.html", args[2]), text.as_bytes()).unwrap();
        let out = serde_json::json!({"id": id, "encoding": used.name(), "source": source, "bytes": text.len(), "replacements": errors});
        writeln!(log, "{out}").unwrap();
    }
}
