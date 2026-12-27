// Same protocol as bench/engines/fibrin/main.blood: golang.org/x/net/html, with cascadia for selectors.
package main

import (
	"bufio"
	"bytes"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/andybalholm/cascadia"
	"golang.org/x/net/html"
)

func parse(b []byte) *html.Node {
	doc, err := html.ParseWithOptions(bytes.NewReader(b), html.ParseOptionEnableScripting(false))
	if err != nil {
		panic(err)
	}
	return doc
}

var sink *html.Node

func main() {
	cmd := os.Args[1]
	b, err := os.ReadFile(os.Args[2])
	if err != nil {
		panic(err)
	}
	n := 0
	if len(os.Args) > 3 {
		n, _ = strconv.Atoi(os.Args[3])
	}
	var selectors []cascadia.Matcher
	for _, s := range Selectors {
		group, err := cascadia.ParseGroup(s)
		if err != nil {
			panic(err)
		}
		selectors = append(selectors, group)
	}
	w := bufio.NewWriter(os.Stdout)
	defer w.Flush()
	switch cmd {
	case "parse":
		for i := 0; i < n; i++ {
			start := time.Now()
			sink = parse(b)
			fmt.Fprintln(w, time.Since(start).Nanoseconds())
			sink = nil
		}
	case "query":
		doc := parse(b)
		check := 0
		for i := 0; i < n; i++ {
			start := time.Now()
			check = 0
			for _, s := range selectors {
				check += len(cascadia.QueryAll(doc, s))
			}
			fmt.Fprintln(w, time.Since(start).Nanoseconds())
		}
		fmt.Fprintln(w, "check", check)
	case "counts":
		doc := parse(b)
		var counts []string
		for _, s := range selectors {
			counts = append(counts, strconv.Itoa(len(cascadia.QueryAll(doc, s))))
		}
		fmt.Fprintln(w, strings.Join(counts, " "))
	default:
		os.Exit(2)
	}
}
