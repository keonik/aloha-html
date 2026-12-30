import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import org.jsoup.Jsoup;
import org.jsoup.nodes.*;

/** jsoup. argv: DIR. */
public class Dump {
    static void walk(StringBuilder out, Node n, int d) {
        String pad = "| " + "  ".repeat(d);
        if (n instanceof TextNode t) out.append(pad).append('"').append(t.getWholeText()).append("\"\n");
        else if (n instanceof DataNode t) out.append(pad).append('"').append(t.getWholeData()).append("\"\n");
        else if (n instanceof Comment c) out.append(pad).append("<!-- ").append(c.getData()).append(" -->\n");
        else if (n instanceof DocumentType t) {
            String p = t.publicId(), s = t.systemId();
            out.append(pad).append("<!DOCTYPE ").append(t.name());
            if (!p.isEmpty() || !s.isEmpty()) out.append(" \"").append(p).append("\" \"").append(s).append('"');
            out.append(">\n");
        } else if (n instanceof Element e) {
            String ns = e.tag().namespace();
            String prefix = ns.endsWith("svg") ? "svg " : ns.endsWith("MathML") ? "math " : "";
            out.append(pad).append('<').append(prefix).append(e.tagName()).append(">\n");
            var attrs = new ArrayList<String>();
            for (Attribute a : e.attributes()) attrs.add(a.getKey() + "=\"" + a.getValue() + "\"");
            attrs.sort(null);
            for (String a : attrs) out.append(pad).append("  ").append(a).append('\n');
            if (e.tagName().equals("template") && prefix.isEmpty()) {
                out.append(pad).append("  content\n");
                d++;
            }
            for (Node c : e.childNodes()) walk(out, c, d + 1);
        }
    }

    public static void main(String[] args) throws Exception {
        int total = new File(args[0]).list((dir, name) -> name.endsWith(".html")).length;
        var results = new ArrayList<String>();
        for (int i = 0; i < total; i++) {
            var out = new StringBuilder();
            try {
                var bytes = Files.readAllBytes(new File(args[0], i + ".html").toPath());
                for (Node c : Jsoup.parse(new String(bytes, StandardCharsets.UTF_8)).childNodes()) walk(out, c, 0);
                if (!out.isEmpty()) out.setLength(out.length() - 1);
                results.add(out.toString());
            } catch (Exception e) {
                results.add("ERROR " + e.getClass().getSimpleName());
            }
        }
        System.out.write(String.join("\u0001\u0002NEXT\u0002\u0001", results).getBytes(StandardCharsets.UTF_8));
        System.out.flush();
    }
}
