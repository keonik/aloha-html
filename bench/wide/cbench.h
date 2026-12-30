#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static void parse_free(const char *html, size_t len);
static size_t count(const char *html, size_t len);

static uint64_t now_ns(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (uint64_t) t.tv_sec * 1000000000u + (uint64_t) t.tv_nsec;
}

int main(int argc, char **argv)
{
    if (argc != 3) return 2;
    FILE *f = fopen(argv[1], "rb");
    if (!f) return 1;
    fseek(f, 0, SEEK_END);
    size_t len = (size_t) ftell(f);
    fseek(f, 0, SEEK_SET);
    char *html = malloc(len + 1);
    if (fread(html, 1, len, f) != len) return 1;
    html[len] = 0;
    fclose(f);
    if (strcmp(argv[2], "count") == 0) {
        printf("%zu\n", count(html, len));
        return 0;
    }
    unsigned long long v[4];
    if (sscanf(argv[2], "%llu,%llu,%llu,%llu", &v[0], &v[1], &v[2], &v[3]) != 4) return 2;
    for (int phase = 0; phase < 2; phase++) {
        uint64_t ms = v[2 * phase], n = v[2 * phase + 1], begin = now_ns();
        for (uint64_t i = 0; i < n || now_ns() - begin < ms * 1000000u; i++) {
            uint64_t start = now_ns();
            parse_free(html, len);
            printf("%c %llu\n", phase ? 't' : 'w', (unsigned long long) (now_ns() - start));
        }
    }
    return 0;
}
