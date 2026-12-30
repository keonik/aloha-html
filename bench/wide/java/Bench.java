import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;

/** jsoup. argv: FILE SPEC. See PROTOCOL.md. */
public class Bench {
    static volatile Document sink;

    public static void main(String[] args) throws Exception {
        byte[] data = Files.readAllBytes(Path.of(args[0]));
        if (args[1].equals("count")) {
            System.out.println(Jsoup.parse(new String(data, StandardCharsets.UTF_8)).getAllElements().size() - 1);
            return;
        }
        String[] s = args[1].split(",");
        StringBuilder out = new StringBuilder();
        for (int phase = 0; phase < 2; phase++) {
            long ms = Long.parseLong(s[2 * phase]), n = Long.parseLong(s[2 * phase + 1]);
            long begin = System.nanoTime();
            for (long i = 0; i < n || System.nanoTime() - begin < ms * 1_000_000; i++) {
                long start = System.nanoTime();
                sink = Jsoup.parse(new String(data, StandardCharsets.UTF_8));
                sink = null;
                out.append(phase == 0 ? "w " : "t ").append(System.nanoTime() - start).append('\n');
            }
        }
        System.out.print(out);
    }
}
