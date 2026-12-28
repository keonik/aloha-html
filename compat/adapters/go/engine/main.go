package main

import (
	"bufio"
	"bytes"
	"encoding/binary"
	"io"
	"os"
	"strings"

	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
	"golang.org/x/net/html/charset"
)

func put(out *bytes.Buffer, s string) {
	binary.Write(out, binary.LittleEndian, uint32(len(s)))
	out.WriteString(s)
}

func write(out *bytes.Buffer, n *html.Node) {
	switch n.Type {
	case html.TextNode:
		out.WriteByte(2)
		put(out, n.Data)
	case html.CommentNode:
		out.WriteByte(3)
		put(out, n.Data)
	case html.DoctypeNode:
		var public, system string
		for _, a := range n.Attr {
			if a.Key == "public" {
				public = a.Val
			} else if a.Key == "system" {
				system = a.Val
			}
		}
		out.WriteByte(4)
		put(out, n.Data)
		put(out, public)
		put(out, system)
	case html.ElementNode:
		out.WriteByte(1)
		out.WriteByte(map[string]byte{"": 0, "svg": 1, "math": 2}[n.Namespace])
		put(out, n.Data)
		binary.Write(out, binary.LittleEndian, uint32(len(n.Attr)))
		for _, a := range n.Attr {
			out.WriteByte(map[string]byte{"": 0, "xlink": 1, "xml": 2, "xmlns": 3}[a.Namespace])
			if a.Namespace != "" {
				put(out, a.Namespace+":"+a.Key)
			} else {
				put(out, a.Key)
			}
			put(out, a.Val)
		}
		if n.Namespace == "" && n.DataAtom == atom.Template {
			out.WriteByte(1)
			children(out, n)
			out.WriteByte(0)
		} else {
			out.WriteByte(0)
			children(out, n)
		}
		out.WriteByte(0)
	}
}

func children(out *bytes.Buffer, n *html.Node) {
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		write(out, c)
	}
}

func handle(op byte, scripting bool, arg string, input []byte) (byte, []byte) {
	out := &bytes.Buffer{}
	if op == 4 {
		_, name, _ := charset.DetermineEncoding(input, "")
		return 0, []byte(name)
	}
	out.WriteByte(0)
	option := html.ParseOptionEnableScripting(scripting)
	if op == 1 {
		doc, err := html.ParseWithOptions(bytes.NewReader(input), option)
		if err != nil {
			return 2, []byte(err.Error())
		}
		children(out, doc)
	} else {
		namespace, name, found := strings.Cut(arg, " ")
		if !found {
			namespace, name = "", arg
		}
		context := &html.Node{Type: html.ElementNode, Data: name, DataAtom: atom.Lookup([]byte(name)), Namespace: namespace}
		nodes, err := html.ParseFragmentWithOptions(bytes.NewReader(input), context, option)
		if err != nil {
			return 2, []byte(err.Error())
		}
		for _, n := range nodes {
			write(out, n)
		}
	}
	out.WriteByte(0)
	return 0, out.Bytes()
}

func main() {
	in := bufio.NewReader(os.Stdin)
	for {
		var size uint32
		if binary.Read(in, binary.LittleEndian, &size) != nil {
			return
		}
		frame := make([]byte, size)
		if _, err := io.ReadFull(in, frame); err != nil {
			return
		}
		n := int(binary.LittleEndian.Uint16(frame[3:]))
		status, body := func() (status byte, body []byte) {
			defer func() {
				if recover() != nil {
					status, body = 2, []byte("panic")
				}
			}()
			return handle(frame[0], frame[1] != 0, string(frame[5:5+n]), frame[5+n:])
		}()
		binary.Write(os.Stdout, binary.LittleEndian, uint32(len(body)+1))
		os.Stdout.Write([]byte{status})
		os.Stdout.Write(body)
	}
}
