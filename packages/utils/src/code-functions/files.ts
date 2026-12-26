import type { ProgramLanguage } from "../code-run/languages";
import type { Signature } from "./values";
import { LANGUAGES } from "../code-run/languages";
import * as c from "./c";
import * as cpp from "./cpp";
import * as go from "./go";
import * as java from "./java";
import * as javascript from "./javascript";
import * as python from "./python";

const WRITERS: Record<
  ProgramLanguage,
  {
    starter: (signature: Signature, body: string) => string;
    main: (signature: Signature, file: string) => string;
  }
> = { c, cpp, go, java, javascript, python };

/** The empty function a student starts with. */
export const functionStarter = (
  language: ProgramLanguage,
  signature: Signature,
  body = "",
) => WRITERS[language].starter(signature, body);

/** Everything the runner needs when a student only writes a function. */
export function functionFiles(
  language: ProgramLanguage,
  signature: Signature,
  code: string,
): Record<string, string> {
  const { mainFile, functionFile } = LANGUAGES[language];
  return {
    [mainFile]: WRITERS[language].main(signature, functionFile),
    [functionFile]: code,
  };
}

const PROGRAM_STARTERS: Record<ProgramLanguage, string> = {
  c: `#include <stdio.h>

int main(void) {
    
    return 0;
}
`,
  cpp: `#include <iostream>
using namespace std;

int main() {
    
    return 0;
}
`,
  java: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        
    }
}
`,
  python: "",
  javascript: `const lines = require("fs").readFileSync(0, "utf8").split("\\n");

`,
  go: `package main

import "fmt"

func main() {
    fmt.Println()
}
`,
};

/** For an exercise that reads its input and prints the answer. */
export const programStarter = (language: ProgramLanguage) =>
  PROGRAM_STARTERS[language];
