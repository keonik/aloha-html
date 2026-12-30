require "nokogiri"

_, path, spec = ARGV
data = File.binread(path).force_encoding("UTF-8")
parse = -> { Nokogiri::HTML5::Document.parse(data) }

if spec == "count"
  puts parse.().xpath("//*").size
  exit
end
warm_ms, warm_n, timed_ms, timed_n = spec.split(",").map(&:to_i)
now = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC, :nanosecond) }
out = []
[["w", warm_ms, warm_n], ["t", timed_ms, timed_n]].each do |tag, ms, n|
  begin_at, i = now.(), 0
  while i < n || now.() - begin_at < ms * 1_000_000
    start = now.()
    doc = parse.()
    doc = nil
    out << "#{tag} #{now.() - start}"
    i += 1
  end
end
puts out
