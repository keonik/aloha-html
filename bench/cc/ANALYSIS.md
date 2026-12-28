### Every mismatch, read by hand

Written after the comparison of 27 December 2026. The match rates above count all of these against
Fibrin, including the ones below that are not Fibrin's doing.

**Against parse5 (27 pages)**

| pages | cause |
|--:|---|
| 18 | Markup inside `<select>`. The current standard has no "in select" mode, so elements there are kept. Fibrin and html5ever keep them; parse5 8.1.1 drops them. |
| 6 | `<?...>`. The current standard makes a processing instruction of it, as Fibrin does; html5ever and parse5 make a comment. All six are also the six below. |
| 1 | Page 0436: the standard's SVG table renames `fedropshadow` to `feDropShadow`; parse5 does not. |
| 2 | Pages 1830 and 2401 start with several byte order marks. An artifact of this harness: a browser drops one, the UTF-8 copy has that one removed, and Fibrin's and html5ever's byte APIs then drop another, which parse5, given a string, does not. Fibrin given the original bytes keeps what it should. |

**Against html5ever (7 pages)**

| pages | cause |
|--:|---|
| 6 | The processing instructions above. |
| 1 | Page 3186: a script full of U+FEFF characters. html5ever's tree lacks some of them; Fibrin and parse5 agree. Probably html5ever treating one at the start of an input chunk as a byte order mark; not confirmed in its source. |

An example of the processing instruction case, page 0265:

````
Fibrin:                          html5ever and parse5:
|     <?php /**                  |     <!-- ?php
...                              /**
?>                               ? -->
````

**Original bytes (3 pages build a different tree from the UTF-8 copy):** 1830 and 2401, the byte
order marks above; 1704 declares no encoding and is not UTF-8, where Fibrin takes windows-1252 and the
harness's detector guessed windows-1251.

No page was affected by Fibrin's depth or formatting limits.

The standard was checked at <https://html.spec.whatwg.org/multipage/parsing.html> on 27 December
2026: the SVG table row and the missing "in select" mode were read verbatim; the processing
instruction tokenizer states only in summary.
