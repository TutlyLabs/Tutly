"""Says what is wrong with Python files before any of them runs."""

import sys

is_right = True
for name in sys.argv[1:]:
    try:
        with open(name, encoding="utf-8") as file:
            compile(file.read(), name, "exec")
    except SyntaxError as error:
        is_right = False
        print(
            f"{name}:{error.lineno or 1}:{error.offset or 1}: "
            f"error: {type(error).__name__}: {error.msg}",
            file=sys.stderr,
        )
    except (UnicodeDecodeError, ValueError) as error:
        is_right = False
        print(f"{name}:1:1: error: {error}", file=sys.stderr)
sys.exit(not is_right)
