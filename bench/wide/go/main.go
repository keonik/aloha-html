package main

import (
	"bufio"
	"bytes"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"golang.org/x/net/html"
)

func parse(b []byte) *html.Node {
	doc, err := html.ParseWithOptions(bytes.NewReader(b), html.ParseOptionEnableScripting(false))
	if err != nil {
		panic(err)
	}
	return doc
}

func elements(n *html.Node) (c int) {
	if n.Type == html.ElementNode {
		c = 1
	}
	for k := n.FirstChild; k != nil; k = k.NextSibling {
		c += elements(k)
	}
	return
}

var sink *html.Node

func main() {
	b, err := os.ReadFile(os.Args[1])
	if err != nil {
		panic(err)
	}
	if os.Args[2] == "count" {
		fmt.Println(elements(parse(b)))
		return
	}
	var v []int
	for _, s := range strings.Split(os.Args[2], ",") {
		x, _ := strconv.Atoi(s)
		v = append(v, x)
	}
	w := bufio.NewWriter(os.Stdout)
	defer w.Flush()
	for phase, tag := range []string{"w", "t"} {
		ms, n := time.Duration(v[2*phase])*time.Millisecond, v[2*phase+1]
		begin := time.Now()
		for i := 0; i < n || time.Since(begin) < ms; i++ {
			start := time.Now()
			sink = parse(b)
			sink = nil
			fmt.Fprintln(w, tag, time.Since(start).Nanoseconds())
		}
	}
}
