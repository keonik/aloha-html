# Driver protocol

`DRIVER [ENGINE] FILE SPEC`, SPEC = `warm_ms,warm_n,timed_ms,timed_n`.

The file is read once into memory. Each iteration decodes (where the library wants a string), parses
into the library's result and drops the previous one. Warm-up runs until both `warm_n` iterations and
`warm_ms` have passed and prints `w NANOSECONDS` per iteration; the timed phase does the same with
`timed_*` and prints `t NANOSECONDS`. `0,1,0,0` is one cold parse. SPEC `count` parses once and
prints the number of elements in the result, as a check that the parsers do the same work.
