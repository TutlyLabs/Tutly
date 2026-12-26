import { Plus, X } from "lucide-react";

import {
  isUsableName,
  problemOf,
  type Signature,
  type ValueType,
} from "@tutly/utils/code-functions";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";

import { Choice } from "./Choice";
import { Field, INPUT } from "./Field";

const BASES = [
  ["int", "Whole number", "Whole numbers"],
  ["long", "Large whole number", "Large whole numbers"],
  ["double", "Decimal number", "Decimal numbers"],
  ["string", "Text", "Texts"],
  ["bool", "True or false", "True or false"],
] as const;

const TYPES: { value: ValueType; label: string }[] = [
  ...BASES.map(([base, one]) => ({ value: base as ValueType, label: one })),
  ...BASES.map(([base, , many]) => ({
    value: `${base}[]` as ValueType,
    label: `List: ${many.toLowerCase()}`,
  })),
  ...BASES.map(([base, , many]) => ({
    value: `${base}[][]` as ValueType,
    label: `Table: ${many.toLowerCase()}`,
  })),
];
const NOTHING = "nothing";

/** The function that students write, once for all languages. */
export function SignatureField({
  signature,
  onChange,
}: {
  signature: Signature;
  onChange: (signature: Signature) => void;
}) {
  const { params, returns } = signature;
  const change = (
    index: number,
    changes: Partial<Signature["params"][number]>,
  ) =>
    onChange({
      ...signature,
      params: params.map((param, at) =>
        at === index ? { ...param, ...changes } : param,
      ),
    });
  const freeName = ["a", "b", "k", "n", "x", "y", "z", "m"].find(
    (name) =>
      isUsableName(name) && !params.some((param) => param.name === name),
  );
  const problem = problemOf(signature);
  return (
    <Field
      label="The function"
      isProblem={problem !== null}
      note={
        problem ??
        "Every language gets it with these names. Tests have one value on each line."
      }
    >
      {({ id, describedBy }) => (
        <div className="grid gap-2">
          <Input
            id={id}
            aria-describedby={describedBy}
            value={signature.name}
            onChange={({ target }) =>
              onChange({ ...signature, name: target.value.trim() })
            }
            spellCheck={false}
            className={`${INPUT} font-mono`}
          />
          {params.map(({ name, type }, index) => (
            <div
              key={index}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_2rem] items-center gap-2"
            >
              <Input
                aria-label={`Name of value ${index + 1}`}
                value={name}
                onChange={({ target }) =>
                  change(index, { name: target.value.trim() })
                }
                spellCheck={false}
                className={`${INPUT} font-mono`}
              />
              <Choice
                label={`Type of ${name}`}
                value={type}
                options={TYPES}
                onChange={(next) => change(index, { type: next })}
              />
              {params.length > 1 && (
                <button
                  type="button"
                  aria-label={`Delete ${name}`}
                  onClick={() =>
                    onChange({
                      ...signature,
                      params: params.filter((_, at) => at !== index),
                    })
                  }
                  className="text-muted-foreground hover:text-foreground grid h-9 cursor-pointer place-items-center rounded-full"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {params.length < 8 && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  onChange({
                    ...signature,
                    params: [...params, { name: freeName ?? "", type: "int" }],
                  })
                }
              >
                <Plus /> Add a value
              </Button>
            )}
            <div className="text-muted-foreground flex items-center gap-2">
              It gives back
              <Choice
                isPlain
                label="It gives back"
                value={returns ?? NOTHING}
                options={[
                  ...TYPES,
                  {
                    value: NOTHING,
                    label: "Nothing, it changes the first list",
                  },
                ]}
                onChange={(next) =>
                  onChange({
                    ...signature,
                    returns: next === NOTHING ? null : next,
                  })
                }
              />
            </div>
          </div>
        </div>
      )}
    </Field>
  );
}
