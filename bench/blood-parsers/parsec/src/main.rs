use std::hint::black_box; use std::io::Write; use std::time::Instant;
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let bytes = std::fs::read(&a[2]).unwrap();
    let text = std::str::from_utf8(&bytes).unwrap();
    let n: usize = a[3].parse().unwrap();
    if a[1] == "parse" {
        for _ in 0..n { let s = Instant::now(); black_box(parsec::parse(black_box(text), false)); println!("{}", s.elapsed().as_nanos()); }
        println!("check 0");
    } else {
        let d = parsec::parse(text, false);
        std::io::stdout().write_all(d.inner_html(d.root()).as_bytes()).unwrap();
    }
}
