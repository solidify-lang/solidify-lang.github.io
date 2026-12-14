(function () {
  'use strict';
  const programs = [
    {
      name: 'hello.sld',
      title: 'Hello, world',
      note: 'The smallest program that talks to the outside world.',
      code: String.raw`export func main() -> int {
    $write(1, "Hello, world!\n", 14);
    return 0;
}`
    },
    {
      name: 'welcome.sld',
      title: 'Say hello',
      note: 'A friendlier hello using the standard library.',
      code: String.raw`use "std/io";

export func main() -> int {
    println("Hi there. Welcome to Solidify.");
    print("The answer is ");
    print_int(40 + 2);
    println(".");
    return 0;
}`
    },
    {
      name: 'fizzbuzz.sld',
      title: 'FizzBuzz',
      note: 'Loops, remainders, and branching in fifteen lines.',
      code: String.raw`use "std/io";

export func main() -> int {
    for i in 1..21 {
        if i % 15 == 0 {
            println("FizzBuzz");
        } else if i % 3 == 0 {
            println("Fizz");
        } else if i % 5 == 0 {
            println("Buzz");
        } else {
            print_int(i);
            println("");
        }
    }
    return 0;
}`
    },
    {
      name: 'fibonacci.sld',
      title: 'Fibonacci',
      note: 'Recursion, the way you would write it on paper.',
      code: String.raw`use "std/io";

func fib(n: int) -> int {
    if n < 2 { return n; }
    return fib(n - 1) + fib(n - 2);
}

export func main() -> int {
    print("fib: ");
    for i in 0..12 {
        print_int(fib(i));
        print(" ");
    }
    println("");
    return 0;
}`
    },
    {
      name: 'factorial.sld',
      title: 'Factorial',
      note: 'A tiny function called from a range loop.',
      code: String.raw`use "std/io";

func fact(n: int) -> int {
    if n <= 1 { return 1; }
    return n * fact(n - 1);
}

export func main() -> int {
    for i in 0..10 {
        print_int(i);
        print("! = ");
        print_int(fact(i));
        println("");
    }
    return 0;
}`
    },
    {
      name: 'library_tour.sld',
      title: 'Library tour',
      note: 'Sorting, gcd, parsing, strings, and asserts together.',
      code: String.raw`use "std/assert";
use "std/io";
use "std/math";
use "std/sort";
use "std/str";

export func main() -> int {
    let mut xs = [9, 2, 7, 1, 8, 3];
    sort(xs);
    require(xs[0] == 1 and xs[5] == 9);
    require(sum(xs) == 30);
    require(gcd(84, 36) == 12);
    require(parse_int("2026") == 2026);
    require(str_eq("solid", "solid"));
    print("sorted: ");
    for i, v in xs {
        if i > 0 { print(", "); }
        print_int(v);
    }
    println("");
    return 42;
}`
    },
    {
      name: 'shapes.sld',
      title: 'Shapes',
      note: 'A struct and an impl block with a static method call.',
      code: String.raw`use "std/io";

type Square = { side: int };

impl Square {
    func area(self: *Square) -> int {
        return self.side * self.side;
    }
}

export func main() -> int {
    let s = Square { side: 9 };
    print("area = ");
    print_int(s.area());
    println("");
    return 0;
}`
    },
    {
      name: 'structs.sld',
      title: 'Structs',
      note: 'Records, pointers, and writing through a field.',
      code: String.raw`use "std/io";

type Point = { x: int, y: int };

func dist2(p: *Point) -> int {
    return p.x * p.x + p.y * p.y;
}

export func main() -> int {
    let p = Point { x: 3, y: 4 };
    print("dist2 = ");
    print_int(dist2(p));
    println("");
    p.x = 6;
    print("moved = ");
    print_int(p.x);
    println("");
    return 0;
}`
    },
    {
      name: 'enums.sld',
      title: 'Enums and match',
      note: 'Tagged values with payloads and a fallback arm.',
      code: String.raw`use "std/io";

type Token = enum {
    Eof,
    Number(value: int),
    Word(text: []const byte),
};

func describe(tok: Token) -> int {
    match tok {
        Eof => {
            println("end of input");
            return 0;
        },
        Number(n) => {
            print_int(n);
            println(" is a number");
            return n;
        },
        otherwise => {
            println("something else");
            return -1;
        },
    }
}

export func main() -> int {
    describe(Number(42));
    describe(Eof);
    return 0;
}`
    },
    {
      name: 'slices.sld',
      title: 'Slices',
      note: 'A view shares its storage, so writes reach the root.',
      code: String.raw`use "std/io";

export func main() -> int {
    let xs = [10, 20, 30, 40, 50];
    let view = xs[1..4];
    print("view: ");
    for v in view { print_int(v); print(" "); }
    println("");
    view[1] = 99;
    print("xs:   ");
    for v in xs { print_int(v); print(" "); }
    println("");
    return 0;
}`
    },
    {
      name: 'loops.sld',
      title: 'Loops',
      note: 'A stepped while, a do while, and indexed iteration.',
      code: String.raw`use "std/io";

export func main() -> int {
    let mut n = 0;
    while n < 6 : (n += 1) {
        if n == 3 { continue; }
        print_int(n);
        print(" ");
    }
    println("");

    let mut d = 0;
    do { d += 1; } while d < 3;
    print("done at ");
    print_int(d);
    println("");

    for i, v in [7, 8, 9] {
        print("[");
        print_int(i);
        print("]=");
        print_int(v);
        print(" ");
    }
    println("");
    return 0;
}`
    },
    {
      name: 'arithmetic.sld',
      title: 'Arithmetic',
      note: 'Checked math, explicit casts, and wrapping intrinsics.',
      code: String.raw`use "std/io";

export func main() -> int {
    let a = 17;
    let b = 5;
    print_int(a + b); println("");
    print_int(a - b); println("");
    print_int(a * b); println("");
    print_int(a / b); println("");
    print_int(a % b); println("");
    print("cast: ");
    print_int(300 as u8);
    println("");
    print("wrap: ");
    print_int($add_wrap(2147483647, 1));
    println("");
    return 0;
}`
    },
    {
      name: 'macros.sld',
      title: 'Macros',
      note: 'A hygienic template expanded before the program runs.',
      code: String.raw`use "std/io";

macro unless(cond, body) => quote {
    if not (unquote(cond)) { unquote(body); }
};

export func main() -> int {
    let mut n = 0;
    unless(n == 1, { n += 7; });
    print("n = ");
    print_int(n);
    println("");
    return 0;
}`
    },
    {
      name: 'errors.sld',
      title: 'Errors',
      note: 'Errors are values, caught at the call site with rescue.',
      code: String.raw`use "std/io";

errors ParseError = {
    Empty,
    BadDigit,
};

func first(s: []const byte) -> int !! ParseError {
    if s.len == 0 { raise error.Empty; }
    return s[0];
}

export func main() -> int {
    let text = "";
    let v = first(text) rescue |e| {
        print("empty input, code ");
        print_int(e);
        println("");
        return 1;
    };
    print("first = ");
    print_int(v);
    println("");
    return 0;
}`
    },
    {
      name: 'primes.sld',
      title: 'Primes',
      note: 'A sweep over a range using std/math.',
      code: String.raw`use "std/io";
use "std/math";

export func main() -> int {
    println("primes under 40:");
    for n in 2..40 {
        if is_prime(n) {
            print_int(n);
            print(" ");
        }
    }
    println("");
    return 0;
}`
    },
    {
      name: 'sort_search.sld',
      title: 'Sort and sum',
      note: 'An in-place sort and a total from std/sort.',
      code: String.raw`use "std/io";
use "std/sort";

export func main() -> int {
    let xs = [42, 7, 19, 3, 88, 12, 5];
    sort(xs);
    println("sorted:");
    for v in xs { print_int(v); print(" "); }
    println("");
    print("total = ");
    print_int(sum(xs));
    println("");
    return 0;
}`
    },
    {
      name: 'strings.sld',
      title: 'Strings',
      note: 'NUL-terminated helpers from std/str.',
      code: String.raw`use "std/io";
use "std/str";

export func main() -> int {
    let s = "Solidify";
    print("length = ");
    print_int(str_len(s));
    println("");
    if str_eq(s, "Solidify") { println("it matches"); }
    if starts_with(s, "Solid") { println("starts with Solid"); }
    print_int(parse_int("-2048"));
    println("");
    return 0;
}`
    }
  ];
  if (typeof window !== 'undefined') window.SolidifyPrograms = programs;
  if (typeof module !== 'undefined' && module.exports) module.exports = programs;
})();
