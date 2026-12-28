package html

import "C"

import (
	"encoding/binary"
	"errors"
	"io"
	"os"
	"runtime"
	"unsafe"

	a "golang.org/x/net/html/atom"
)

func fibrinTake(handle C.uint64_t) ([]byte, error) {
	if handle == 0 {
		return nil, errors.New("html: libfibrin refused the call")
	}
	out := make([]byte, C.fb_len(handle))
	if C.fb_take(handle, (*C.uint8_t)(unsafe.SliceData(out)), C.size_t(len(out))) != 0 {
		return nil, errors.New("html: libfibrin lost the result")
	}
	return out, nil
}

func fibrinPtr(b []byte) *C.uint8_t { return (*C.uint8_t)(unsafe.SliceData(b)) }

func fibrinBuild(tree []byte, top *Node) {
	at := 1
	str := func() string {
		n := int(binary.LittleEndian.Uint32(tree[at:]))
		at += 4 + n
		return string(tree[at-n : at])
	}
	stack := []*Node{top}
	for len(stack) > 0 {
		parent := stack[len(stack)-1]
		kind := tree[at]
		at++
		switch kind {
		case 0:
			stack = stack[:len(stack)-1]
		case 1:
			ns := []string{"", "svg", "math"}[tree[at]]
			at++
			n := &Node{Type: ElementNode, Namespace: ns, Data: str()}
			n.DataAtom = a.Lookup([]byte(n.Data))
			count := int(binary.LittleEndian.Uint32(tree[at:]))
			at += 4
			for i := 0; i < count; i++ {
				attrNS := []string{"", "xlink", "xml", "xmlns"}[tree[at]]
				at++
				key := str()
				if attrNS != "" {
					for j := 0; j < len(key); j++ {
						if key[j] == ':' {
							key = key[j+1:]
							break
						}
					}
				}
				n.Attr = append(n.Attr, Attribute{Namespace: attrNS, Key: key, Val: str()})
			}
			parent.AppendChild(n)
			stack = append(stack, n)
			if tree[at] == 1 {
				stack = append(stack, n)
			}
			at++
		case 2:
			parent.AppendChild(&Node{Type: TextNode, Data: str()})
		case 3:
			parent.AppendChild(&Node{Type: CommentNode, Data: str()})
		case 4:
			n := &Node{Type: DoctypeNode, Data: str()}
			public, system := str(), str()
			if public != "" {
				n.Attr = append(n.Attr, Attribute{Key: "public", Val: public})
			}
			if system != "" {
				n.Attr = append(n.Attr, Attribute{Key: "system", Val: system})
			}
			parent.AppendChild(n)
		case 5:
			target := str()
			parent.AppendChild(&Node{Type: CommentNode, Data: "?" + target + " " + str() + "?"})
		}
	}
}

func fibrinInput(r io.Reader) ([]byte, error) {
	input, err := io.ReadAll(r)
	if err == nil && os.Getenv("FIBRIN_POISON") != "" {
		input = []byte("<x-poison></x-poison>")
	}
	return input, err
}

func fibrinFlags(opts []ParseOption) C.uint32_t {
	p := &parser{scripting: true}
	for _, f := range opts {
		f(p)
	}
	var flags C.uint32_t
	if p.scripting {
		flags |= 1
	}
	if os.Getenv("FIBRIN_MATCH") != "" {
		flags |= 4 | 8
	}
	return flags
}

func ParseWithOptions(r io.Reader, opts ...ParseOption) (*Node, error) {
	input, err := fibrinInput(r)
	if err != nil {
		return nil, err
	}
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	tree, err := fibrinTake(C.fb_parse(fibrinPtr(input), C.size_t(len(input)), fibrinFlags(opts)|2))
	if err != nil {
		return nil, err
	}
	doc := &Node{Type: DocumentNode}
	fibrinBuild(tree, doc)
	return doc, nil
}

func ParseFragmentWithOptions(r io.Reader, context *Node, opts ...ParseOption) ([]*Node, error) {
	name := "body"
	if context != nil {
		if context.Type != ElementNode {
			return nil, errors.New("html: ParseFragment of non-element Node")
		}
		if context.DataAtom != a.Lookup([]byte(context.Data)) {
			return nil, errors.New("html: inconsistent Node")
		}
		name = context.Data
		if context.Namespace != "" {
			name = context.Namespace + " " + name
		}
	}
	input, err := fibrinInput(r)
	if err != nil {
		return nil, err
	}
	c := []byte(name)
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	tree, err := fibrinTake(C.fb_parse_fragment(fibrinPtr(input), C.size_t(len(input)), fibrinPtr(c), C.size_t(len(c)), fibrinFlags(opts)))
	if err != nil {
		return nil, err
	}
	holder := &Node{Type: DocumentNode}
	fibrinBuild(tree, holder)
	var nodes []*Node
	for n := holder.FirstChild; n != nil; n = holder.FirstChild {
		holder.RemoveChild(n)
		nodes = append(nodes, n)
	}
	return nodes, nil
}
