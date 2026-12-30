package main

import (
	"bytes"
	"fmt"
	"os"
	"sort"
	"strings"

	"golang.org/x/net/html"
)

func walk(out *[]string, n *html.Node, d int) {
	pad := "| " + strings.Repeat("  ", d)
	switch n.Type {
	case html.TextNode:
		*out = append(*out, pad+`"`+n.Data+`"`)
	case html.CommentNode:
		*out = append(*out, pad+"<!-- "+n.Data+" -->")
	case html.DoctypeNode:
		var p, s string
		for _, a := range n.Attr {
			if a.Key == "public" {
				p = a.Val
			} else if a.Key == "system" {
				s = a.Val
			}
		}
		ids := ""
		if p != "" || s != "" {
			ids = ` "` + p + `" "` + s + `"`
		}
		*out = append(*out, pad+"<!DOCTYPE "+n.Data+ids+">")
	case html.ElementNode:
		prefix := ""
		if n.Namespace != "" {
			prefix = n.Namespace + " "
		}
		*out = append(*out, pad+"<"+prefix+n.Data+">")
		var attrs []string
		for _, a := range n.Attr {
			k := a.Key
			if a.Namespace != "" {
				k = a.Namespace + " " + k
			}
			attrs = append(attrs, k+`="`+a.Val+`"`)
		}
		sort.Strings(attrs)
		for _, a := range attrs {
			*out = append(*out, pad+"  "+a)
		}
		if n.Data == "template" && n.Namespace == "" {
			*out = append(*out, pad+"  content")
			d++
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(out, c, d+1)
		}
	}
}

func main() {
	var results []string
	for i := 0; ; i++ {
		b, err := os.ReadFile(fmt.Sprintf("%s/%d.html", os.Args[1], i))
		if err != nil {
			break
		}
		var out []string
		doc, err := html.ParseWithOptions(bytes.NewReader(b), html.ParseOptionEnableScripting(false))
		if err != nil {
			out = []string{"ERROR"}
		} else {
			for c := doc.FirstChild; c != nil; c = c.NextSibling {
				walk(&out, c, 0)
			}
		}
		results = append(results, strings.Join(out, "\n"))
	}
	fmt.Print(strings.Join(results, "\x01\x02NEXT\x02\x01"))
}
