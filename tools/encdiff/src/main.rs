//! Writes decoder cases with what `encoding_rs` makes of them, for `conform decoders FILE`.
//! Record: label length (u8), label, input length (u32 LE), input, output length (u32 LE), output.
use std::io::Write;

const LABELS: [&str; 40] = [
    "utf-8", "ibm866", "iso-8859-2", "iso-8859-3", "iso-8859-4", "iso-8859-5", "iso-8859-6", "iso-8859-7",
    "iso-8859-8", "iso-8859-8-i", "iso-8859-10", "iso-8859-13", "iso-8859-14", "iso-8859-15", "iso-8859-16",
    "koi8-r", "koi8-u", "macintosh", "windows-874", "windows-1250", "windows-1251", "windows-1252",
    "windows-1253", "windows-1254", "windows-1255", "windows-1256", "windows-1257", "windows-1258",
    "x-mac-cyrillic", "gbk", "gb18030", "big5", "euc-jp", "iso-2022-jp", "shift_jis", "euc-kr",
    "replacement", "utf-16be", "utf-16le", "x-user-defined",
];

/// Escapes and lead bytes of the multi-byte encodings, to reach their states more often than chance.
const LIKELY: &[u8] = b"\x1b$()BIJ@0123\x81\x8e\x8f\xa1\xfe\x30\x39 a\r\n";

fn emit(out: &mut impl Write, label: &str, input: &[u8]) {
    let encoding = encoding_rs::Encoding::for_label_no_replacement(label.as_bytes())
        .unwrap_or(encoding_rs::REPLACEMENT);
    let (text, _) = encoding.decode_without_bom_handling(input);
    // Marrow's `decode` answers text as the parser reads it: CR and CRLF become LF.
    let text = text.replace("\r\n", "\n").replace('\r', "\n");
    out.write_all(&[label.len() as u8]).unwrap();
    out.write_all(label.as_bytes()).unwrap();
    out.write_all(&(input.len() as u32).to_le_bytes()).unwrap();
    out.write_all(input).unwrap();
    out.write_all(&(text.len() as u32).to_le_bytes()).unwrap();
    out.write_all(text.as_bytes()).unwrap();
}

fn main() {
    let mut out = std::io::BufWriter::new(std::io::stdout());
    let mut seed = 0x9e37_79b9_7f4a_7c15u64;
    let mut random = move || {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        seed
    };
    for label in LABELS {
        for b in 0..=255u8 {
            emit(&mut out, label, &[b]);
        }
        // Every two-byte sequence with a high first byte, one case per first byte.
        for lead in 0x80..=0xFFu8 {
            let mut input = Vec::new();
            for trail in 0..=255u8 {
                input.extend_from_slice(&[lead, trail, b'\n']);
            }
            emit(&mut out, label, &input);
        }
        // Random bytes, half of them from the ranges that lead multi-byte sequences and escapes.
        for round in 0..200 {
            let input: Vec<u8> = (0..1 + random() % 300)
                .map(|_| {
                    let r = random();
                    if round % 2 == 0 { r as u8 } else { LIKELY[r as usize % LIKELY.len()] }
                })
                .collect();
            emit(&mut out, label, &input);
        }
    }
    // Four-byte gb18030, sampled across the whole range.
    for a in (0x81..=0xFEu8).step_by(3) {
        let mut input = Vec::new();
        for b in 0x30..=0x39u8 {
            for c in (0x81..=0xFEu8).step_by(5) {
                for d in 0x30..=0x39u8 {
                    input.extend_from_slice(&[a, b, c, d, b'\n']);
                }
            }
        }
        emit(&mut out, "gb18030", &input);
    }
    // JIS X 0212 and every ISO-2022-JP pair.
    for a in 0xA1..=0xFEu8 {
        let mut jis0212 = Vec::new();
        for b in 0xA1..=0xFEu8 {
            jis0212.extend_from_slice(&[0x8F, a, b, b'\n']);
        }
        emit(&mut out, "euc-jp", &jis0212);
    }
    for a in 0x21..=0x7Eu8 {
        let mut pairs = b"\x1b$B".to_vec();
        for b in 0x21..=0x7Eu8 {
            pairs.extend_from_slice(&[a, b]);
        }
        pairs.extend_from_slice(b"\x1b(B");
        emit(&mut out, "iso-2022-jp", &pairs);
    }
}
