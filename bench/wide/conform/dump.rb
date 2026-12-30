require "nokogiri"

def walk(out, n, d)
  pad = "| " + "  " * d
  if n.text? || n.cdata?
    out << "#{pad}\"#{n.content}\""
  elsif n.comment?
    out << "#{pad}<!-- #{n.content} -->"
  elsif n.element?
    href = n.namespace&.href.to_s
    prefix = href.include?("svg") ? "svg " : href.include?("MathML") ? "math " : ""
    out << "#{pad}<#{prefix}#{n.name}>"
    attrs = n.attribute_nodes.map { |a| [a.namespace&.prefix ? "#{a.namespace.prefix} #{a.name}" : a.name, a.value] }
    attrs.sort.each { |k, v| out << "#{pad}  #{k}=\"#{v}\"" }
    if n.name == "template" && prefix.empty?
      out << "#{pad}  content"
      d += 1
    end
    n.children.each { |c| walk(out, c, d + 1) }
  end
end

dir = ARGV[1]
results = (0...Dir.glob("#{dir}/*.html").size).map do |i|
  out = []
  doc = Nokogiri::HTML5::Document.parse(File.binread("#{dir}/#{i}.html").force_encoding("UTF-8"))
  doc.children.each do |c|
    if c.type == Nokogiri::XML::Node::DTD_NODE
      ids = c.external_id || c.system_id ? " \"#{c.external_id}\" \"#{c.system_id}\"" : ""
      out << "| <!DOCTYPE #{c.name}#{ids}>"
    else
      walk(out, c, 0)
    end
  end
  out.join("\n")
rescue StandardError => e
  "ERROR #{e.class}"
end
$stdout.write(results.join("\x01\x02NEXT\x02\x01"))
