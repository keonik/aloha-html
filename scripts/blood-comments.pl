#!/usr/bin/env perl
use strict;
use warnings;

my $token = qr{
  (?<comment> //[^\n]* ) | (?&literal)
  (?(DEFINE)
    (?<literal> (?&raw) | (?&bytes) | (?&block) | (?&string) | (?&char) )
    (?<raw>     \br(?<hashes>\#*)".*?"\k<hashes> )
    (?<bytes>   \bb"(?:\\.|[^"\\]++)*+" )
    (?<block>   """(?:(?&piece)|(?!\n[ \t]*""")[^\\\$])*+\n[ \t]*""" )
    (?<string>  "(?:(?&piece)|[^"\\\$]++)*+" )
    (?<char>    '(?:\\.[^'\n]*|[^'\\\n]+)' )
    (?<piece>   \\. | \$\$ | \$\{(?&code)\} | \$ )
    (?<code>    (?:(?&literal)|\{(?&code)\}|[^{}])*+ )
  )
}xs;

for my $file (@ARGV) {
  open my $in, '<:raw', $file or die "$file: $!\n";
  my $source = do { local $/; <$in> } // '';
  my ($line, $seen) = (0, 0);
  while ($source =~ /$token/g) {
    my $comment = $+{comment} // next;
    $line += substr($source, $seen, $-[0] - $seen) =~ tr/\n//;
    $seen = $-[0];
    print "$file\t$line\t$comment\n";
  }
}
