// golang.org/x/net/html (with cascadia for selectors) driver for bench/cc; see bench/cc/PROTOCOL.md.
package main

import (
	"bytes"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/andybalholm/cascadia"
	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
)

type tally struct{ count, bytes int }

func compile(css string) cascadia.Matcher {
	m, err := cascadia.ParseGroup(css)
	if err != nil {
		panic(err)
	}
	return m
}

var (
	qLinks = compile("a[href]")
	qRows  = compile("table tr")
	qFive  = []cascadia.Matcher{compile("title"), compile(`meta[property^="og:"]`), compile("h1, h2, h3"),
		compile("img[src]"), compile(`script[type="application/ld+json"]`)}
	sink *html.Node
)

// parse returns an error for a page nested past x/net's limit of 512 open elements.
func parse(b []byte) (*html.Node, error) {
	return html.ParseWithOptions(bytes.NewReader(b), html.ParseOptionEnableScripting(false))
}

func attr(n *html.Node, key string) string {
	for _, a := range n.Attr {
		if a.Namespace == "" && a.Key == key {
			return a.Val
		}
	}
	return ""
}

func addText(b *strings.Builder, n *html.Node) {
	if n.Type == html.TextNode {
		b.WriteString(n.Data)
	}
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		addText(b, c)
	}
}

func text(n *html.Node) string {
	var b strings.Builder
	addText(&b, n)
	return b.String()
}

func of(found []string) tally {
	t := tally{count: len(found)}
	for _, s := range found {
		t.bytes += len(s)
	}
	return t
}

func links(doc *html.Node) tally {
	var found []string
	for _, a := range cascadia.QueryAll(doc, qLinks) {
		found = append(found, attr(a, "href"))
	}
	return of(found)
}

func tables(doc *html.Node) tally {
	var rows [][]string
	for _, tr := range cascadia.QueryAll(doc, qRows) {
		var row []string
		for c := tr.FirstChild; c != nil; c = c.NextSibling {
			if c.Type == html.ElementNode && (c.DataAtom == atom.Td || c.DataAtom == atom.Th) {
				row = append(row, text(c))
			}
		}
		rows = append(rows, row)
	}
	var t tally
	for _, row := range rows {
		r := of(row)
		t.count += r.count
		t.bytes += r.bytes
	}
	return t
}

func selected(doc *html.Node) tally {
	var found []string
	for k, q := range qFive {
		for _, n := range cascadia.QueryAll(doc, q) {
			switch k {
			case 1:
				found = append(found, attr(n, "content"))
			case 3:
				found = append(found, attr(n, "src"))
			default:
				found = append(found, text(n))
			}
		}
	}
	return of(found)
}

func read(path string) []byte {
	b, err := os.ReadFile(path)
	if err != nil {
		panic(err)
	}
	return b
}

func main() {
	mode := os.Args[1]
	if mode == "once" {
		b := read(os.Args[2])
		start := time.Now()
		doc, err := parse(b)
		parsed := time.Since(start)
		if err != nil {
			fmt.Fprintln(os.Stderr, "parse error:", err)
			os.Exit(1)
		}
		var t tally
		switch os.Args[3] {
		case "links":
			t = links(doc)
		case "tables":
			t = tables(doc)
		case "select":
			t = selected(doc)
		}
		fmt.Println("t", 0, parsed.Nanoseconds(), (time.Since(start) - parsed).Nanoseconds(), t.count)
		return
	}
	var pages [][]byte
	for _, p := range strings.Split(strings.TrimRight(string(read(os.Args[2])), "\n"), "\n") {
		pages = append(pages, read(p))
	}
	warm, _ := strconv.Atoi(os.Args[3])
	timed, _ := strconv.Atoi(os.Args[4])
	for pass := 0; pass < warm+timed; pass++ {
		tag := "t"
		if pass < warm {
			tag = "w"
		}
		for i, b := range pages {
			if mode == "parse" {
				start := time.Now()
				doc, err := parse(b)
				if err != nil {
					fmt.Println("E", i, err)
					continue
				}
				sink = doc
				sink = nil
				fmt.Println(tag, i, time.Since(start).Nanoseconds())
				continue
			}
			t0 := time.Now()
			doc, err := parse(b)
			t1 := time.Now()
			if err != nil {
				fmt.Println("E", i, err)
				continue
			}
			a := links(doc)
			t2 := time.Now()
			r := tables(doc)
			t3 := time.Now()
			s := selected(doc)
			t4 := time.Now()
			fmt.Println(tag, i, t1.Sub(t0).Nanoseconds(), t2.Sub(t1).Nanoseconds(), t3.Sub(t2).Nanoseconds(), t4.Sub(t3).Nanoseconds(),
				a.count, a.bytes, r.count, r.bytes, s.count, s.bytes)
		}
	}
}
