"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowUp } from "lucide-react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";

import type { Exchange } from "./history";
import { contextOf, foundWords, problemOf } from "./history";

const MarkdownPreview = dynamic(() => import("@/components/MarkdownPreview"), {
  loading: () => <Waiting />,
});

const QUESTIONS = [
  "Which assignments were added last?",
  "How many students are in each of my courses?",
  "Who are the mentors in my course?",
  "How many hand-ins has the newest assignment?",
];
const NO_KEY = "No Gemini API key";
const USUAL_MODEL = "flash";

/** Questions in plain words about the own courses. It only reads. */
export function Assistant() {
  const models = api.aiQuery.getAvailableModels.useQuery(undefined, {
    staleTime: Infinity,
  });
  if (models.data?.error?.includes(NO_KEY)) {
    return (
      <EmptyPage
        thing="speech"
        title="Connect your key first"
        action={
          <Button asChild>
            <Link href="/integrations">Open integrations</Link>
          </Button>
        }
      >
        The assistant answers with the Gemini key of your own account.
      </EmptyPage>
    );
  }
  return <Conversation models={models.data?.models ?? []} />;
}

function Conversation({
  models,
}: {
  models: { name: string; displayName: string }[];
}) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const model =
    chosen ??
    (models.find(({ name }) => name.includes(USUAL_MODEL)) ?? models[0])?.name;
  const { mutateAsync, isPending } =
    api.aiQuery.executeAIQueryCombined.useMutation({
      // It is said in the conversation.
      onError: () => undefined,
    });

  const ask = async (question: string, id = exchanges.length) => {
    const before = exchanges.slice(0, id);
    const answered = (result: Partial<Exchange>) =>
      setExchanges([...before, { ...EMPTY, id, question, ...result }]);
    answered({});
    try {
      const result = await mutateAsync({
        userQuery: question,
        previousContext: contextOf(before) || undefined,
        selectedModel: model,
      });
      const query = result.query ?? null;
      if (!result.ok) {
        answered({ query, error: problemOf(result.error) });
        return;
      }
      const { data } = result;
      answered({
        query,
        answer: result.response ?? "Here is what I found.",
        found: Array.isArray(data) ? data.length : null,
      });
    } catch {
      answered({ error: problemOf() });
    }
  };

  return (
    // As high as the window. Only the answers scroll.
    <div className="mx-auto -mb-10 flex h-[calc(100%+2.5rem)] max-w-[73.5rem] flex-col max-md:-mb-4 max-md:h-[calc(100%+1rem)] lg:pr-[23rem]">
      <h1 className="sr-only">Assistant</h1>
      {/* Turned around, so it starts at the end and stays there. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain">
        <div className="flex grow flex-col gap-8 pt-1 pb-6">
          {exchanges.length === 0 && (
            <Start onAsk={(question) => void ask(question)} />
          )}
          {exchanges.map((exchange) => (
            <ExchangeView
              key={exchange.id}
              exchange={exchange}
              onRetry={() => void ask(exchange.question, exchange.id)}
            />
          ))}
        </div>
      </div>
      <AskField isBusy={isPending} onAsk={(question) => void ask(question)} />
      <div className="text-muted-foreground flex min-h-10 items-center justify-between gap-3 px-1.5 text-[0.8125rem]">
        <p>It can be wrong. Check numbers that matter.</p>
        {models.length > 1 && model && (
          <Select value={model} onValueChange={setChosen}>
            <SelectTrigger
              aria-label="Model"
              className="h-8 w-auto max-w-44 shrink-0 gap-1.5 border-0 bg-transparent px-2 text-[0.8125rem]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {models.map(({ name, displayName }) => (
                <SelectItem key={name} value={name}>
                  {displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </div>
  );
}

const EMPTY: Omit<Exchange, "id" | "question"> = {
  answer: null,
  query: null,
  found: null,
  error: null,
};

function Start({ onAsk }: { onAsk: (question: string) => void }) {
  return (
    <div className="grid grow content-center justify-items-center px-2 py-6 text-center">
      <img
        src="/figures/things/speech.webp"
        alt=""
        width={88}
        height={88}
        className="size-22"
      />
      <h2 className="mt-4 text-2xl font-[650] tracking-[-0.03em]">
        Ask about your courses
      </h2>
      <p className="text-muted-foreground mt-1 max-w-100 text-balance">
        Students, assignments and marks. The assistant only reads and never
        changes anything.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {QUESTIONS.map((question) => (
          <Button
            key={question}
            variant="secondary"
            size="sm"
            className="h-auto min-h-9 max-w-full py-1.5 whitespace-normal"
            onClick={() => onAsk(question)}
          >
            {question}
          </Button>
        ))}
      </div>
    </div>
  );
}

function ExchangeView({
  exchange: { question, answer, query, found, error },
  onRetry,
}: {
  exchange: Exchange;
  onRetry: () => void;
}) {
  return (
    <section aria-label={question} className="flex flex-col gap-3">
      <p className="bg-soft max-w-[85%] self-end rounded-[1rem_0.375rem_1rem_1rem] px-3.5 py-2.25 break-words whitespace-pre-wrap">
        {question}
      </p>
      <div aria-live="polite" className="min-w-0">
        {error ? (
          <p role="alert">
            {error.words}{" "}
            {error.canRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="cursor-pointer font-semibold underline-offset-3 hover:underline"
              >
                Try again
              </button>
            )}
          </p>
        ) : answer === null ? (
          <Waiting />
        ) : (
          <MarkdownPreview
            content={answer}
            fontSize="text-base"
            className={ANSWER}
          />
        )}
        {query && (answer ?? error) && (
          <details className="text-muted-foreground mt-3 text-[0.84375rem]">
            <summary className="hover:text-foreground w-fit cursor-pointer font-medium">
              How this was found
              {found !== null && `, ${foundWords(found)}`}
            </summary>
            <pre className="bg-panel mt-2 overflow-x-auto rounded-xl p-3.5 font-mono text-xs leading-[1.5]">
              {query}
            </pre>
          </details>
        )}
      </div>
    </section>
  );
}

/** Tables like everywhere else: lines between the rows, and no boxes. */
const ANSWER =
  "overflow-x-auto [&_.wmde-markdown_table]:rounded-none! [&_.wmde-markdown_table]:border-0! [&_.wmde-markdown_td]:border-0! [&_.wmde-markdown_td]:border-t! [&_.wmde-markdown_td]:border-line! [&_.wmde-markdown_td]:py-2.5! [&_.wmde-markdown_td]:pr-8! [&_.wmde-markdown_td]:pl-0! [&_.wmde-markdown_th]:border-0! [&_.wmde-markdown_th]:pr-8! [&_.wmde-markdown_th]:pl-0! [&_.wmde-markdown_th]:text-left! [&_.wmde-markdown_th]:text-muted-foreground! [&_.wmde-markdown_th]:font-medium! [&_.wmde-markdown_tr]:border-0! [&_.wmde-markdown_tr]:bg-transparent!";

function Waiting() {
  return (
    <div role="status" className="space-y-2.5 py-1">
      <span className="sr-only">Looking it up</span>
      {["w-4/5", "w-3/5", "w-2/3"].map((width) => (
        <span
          key={width}
          className={`bg-soft block h-4 animate-pulse rounded-md motion-reduce:animate-none ${width}`}
        />
      ))}
    </div>
  );
}

function AskField({
  isBusy,
  onAsk,
}: {
  isBusy: boolean;
  onAsk: (question: string) => void;
}) {
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const send = () => {
    const question = text.trim();
    if (!question || isBusy) return;
    onAsk(question);
    setText("");
    field.current?.focus();
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className="bg-soft focus-within:ring-ring flex min-h-13 shrink-0 items-end rounded-[1.625rem] p-2 focus-within:ring-2"
    >
      <textarea
        ref={field}
        rows={1}
        value={text}
        maxLength={2_000}
        aria-label="Your question"
        placeholder="Ask about your courses"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            send();
          }
        }}
        className="placeholder:text-muted-foreground field-sizing-content max-h-40 min-w-0 flex-1 resize-none bg-transparent px-3 py-1.5 leading-6 outline-none! max-md:text-base"
      />
      <button
        type="submit"
        disabled={!text.trim() || isBusy}
        aria-label="Ask"
        className="bg-primary text-primary-foreground grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition-opacity duration-150 disabled:cursor-default disabled:opacity-35"
      >
        <ArrowUp className="size-4.5" aria-hidden />
      </button>
    </form>
  );
}
