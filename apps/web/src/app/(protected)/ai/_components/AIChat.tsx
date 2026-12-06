"use client";

import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Bug,
  Calendar,
  Code,
  Database,
  MessageSquare,
  Send,
  Star,
  User,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import MarkdownPreview from "@/components/MarkdownPreview";
import { Button } from "@tutly/ui/button";
import { ScrollArea } from "@tutly/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Textarea } from "@tutly/ui/textarea";
import type { SessionUser } from "@/lib/auth";
import { api } from "@/trpc/react";

interface Message {
  id: string;
  role: "user" | "assistant" | "system" | "assistant-debug";
  content: string;
  timestamp: Date;
  queryExecuted?: string;
  queryResults?: any;
  isThinking?: boolean;
}

interface AIChatProps {
  user: SessionUser;
}

interface ModelInfo {
  name: string;
  displayName: string;
  description: string;
  version: string;
}

const EXAMPLE_QUERIES = [
  {
    icon: Calendar,
    text: "Latest assignments in my course",
    category: "Assignments",
    detailed: "Show me the 5 most recently created assignments in my course",
  },
  {
    icon: Users,
    text: "Mentors in my course",
    category: "Mentors",
    detailed: "Who are the mentors assigned to my course?",
  },
  {
    icon: Star,
    text: "Top 3 scores in latest quiz",
    category: "Scores",
    detailed: "Show me top 3 scores in my latest quiz",
  },
  {
    icon: BookOpen,
    text: "My active courses count",
    category: "Courses",
    detailed: "How many active courses am I teaching?",
  },
  {
    icon: BarChart3,
    text: "Submissions for latest assignment",
    category: "Submissions",
    detailed: "How many submissions are there for my latest assignment?",
  },
  {
    icon: Bell,
    text: "Pending submissions count",
    category: "Status",
    detailed: "How many pending submissions do I have across all courses?",
  },
  {
    icon: MessageSquare,
    text: "Latest 3 discussion posts",
    category: "Discussions",
    detailed: "Show me the 3 most recent discussion posts in my courses",
  },
  {
    icon: Database,
    text: "Students in my course",
    category: "Enrollment",
    detailed: "How many students are enrolled in my course?",
  },
  {
    icon: Calendar,
    text: "Due assignments this week",
    category: "Deadlines",
    detailed: "What assignments are due this week in my courses?",
  },
  {
    icon: BarChart3,
    text: "Average score for latest assignment",
    category: "Performance",
    detailed: "What's the average score for my latest assignment?",
  },
  {
    icon: Users,
    text: "Active students today",
    category: "Activity",
    detailed: "How many students were active today?",
  },
  {
    icon: Star,
    text: "Highest scorer in my course",
    category: "Achievement",
    detailed: "Who has the highest overall score in my course?",
  },
];

export default function AIChat({ user }: AIChatProps) {
  const [availableModels, setAvailableModels] = useState<ModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = useState("models/gemini-2.0-flash");
  const [modelsLoading, setModelsLoading] = useState(true);
  const [debugMode, setDebugMode] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `## Hey ${user.name}! 👋

I'm your **smart AI assistant** for Tutly. I can help you explore your learning data by generating and executing database queries in real-time.

**Just ask me anything in plain English!** I'll figure out the right query to get you the information you need.`,
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [conversationContext, setConversationContext] = useState("");
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const executeQueryMutation = api.aiQuery.executeAIQueryCombined.useMutation();

  useEffect(() => {
    const fetchModels = async () => {
      try {
        const response = api.aiQuery.getAvailableModels.useQuery();
        if (response.data?.ok) {
          setAvailableModels(response.data.models);
          if (response.data.models.length > 0) {
            const defaultModel =
              response.data.models.find((m: ModelInfo) =>
                m.name.includes("2.0-flash"),
              ) || response.data.models[0];
            setSelectedModel(defaultModel.name);
          }
        } else {
          console.error("Failed to fetch models:", response.data?.error);
          toast.error("Failed to load available models");
        }
      } catch (error) {
        console.error("Error fetching models:", error);
        toast.error("Failed to load available models");
      } finally {
        setModelsLoading(false);
      }
    };

    void fetchModels();
  }, []);

  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollElement = scrollAreaRef.current.querySelector(
        "[data-radix-scroll-area-viewport]",
      );
      if (scrollElement) {
        scrollElement.scrollTop = scrollElement.scrollHeight;
      }
    }
  }, [messages]);

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: input.trim(),
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    const messageText = input.trim();
    setInput("");
    setIsLoading(true);

    try {
      let thinkingMessageId: string | null = null;
      if (debugMode) {
        const thinkingMessage: Message = {
          id: `thinking-${Date.now()}`,
          role: "assistant",
          content:
            "🤔 **Generating database query** and analyzing your data...",
          timestamp: new Date(),
          isThinking: true,
        };
        thinkingMessageId = thinkingMessage.id;

        setMessages((prev) => [...prev, thinkingMessage]);
      }

      const response = await executeQueryMutation.mutateAsync({
        userQuery: messageText,
        previousContext: conversationContext,
        selectedModel: selectedModel,
      });

      if (thinkingMessageId) {
        setMessages((prev) =>
          prev.filter((msg) => msg.id !== thinkingMessageId),
        );
      }

      if (response.ok) {
        const { query, data, response: aiResponse } = response;

        const messages: Message[] = [];

        const queryMessage: Message = {
          id: `query-${Date.now()}`,
          role: "assistant-debug",
          content: "📋 **Database Query Executed:**",
          timestamp: new Date(),
          queryExecuted: query,
          queryResults: data,
        };
        messages.push(queryMessage);

        const assistantMessage: Message = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          // The planner can return results without a prose summary; show the
          // table rather than an empty assistant bubble.
          content: aiResponse ?? "Here are the results for your question.",
          timestamp: new Date(),
        };
        messages.push(assistantMessage);

        setMessages((prev) => [...prev, ...messages]);

        setConversationContext(
          (prev) =>
            `${prev}\nUser: ${messageText}\nQuery: ${query}\nResults: ${JSON.stringify(data)}\nResponse: ${aiResponse}`,
        );
      } else {
        const errorMessage: Message = {
          id: `error-${Date.now()}`,
          role: "assistant",
          content: response.error?.includes("No Gemini API key")
            ? "⚠️ **Configuration Required**\n\nPlease configure your **Gemini API key** in the [Integrations page](/integrations) to use the AI assistant."
            : `❌ **Error**\n\n${response.error || "Sorry, I encountered an error processing your request. Please try again."}`,
          timestamp: new Date(),
          queryExecuted: response.query,
        };

        setMessages((prev) => [...prev, errorMessage]);
        toast.error("Failed to process request");
      }
    } catch (error) {
      console.error("Chat error:", error);
      setMessages((prev) =>
        prev.filter((msg): msg is Message => !msg.isThinking),
      );

      const errorMessage: Message = {
        id: `error-${Date.now()}`,
        role: "assistant",
        content:
          "❌ **Error**\n\nSorry, I encountered an unexpected error. Please try again.",
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, errorMessage]);
      toast.error("Failed to process request");
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleExampleClick = (example: { text: string; detailed: string }) => {
    setInput(example.detailed);
    inputRef.current?.focus();
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-hidden">
        <ScrollArea ref={scrollAreaRef} className="h-full">
          <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
            {messages.length === 1 && (
              <div className="py-4">
                <div className="mb-6 flex flex-col items-center text-center">
                  <div className="bg-primary/10 text-primary mb-4 grid size-11 place-items-center rounded-xl">
                    <Database className="size-5" />
                  </div>
                  <h2 className="text-foreground text-base font-semibold">
                    What would you like to know?
                  </h2>
                  <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm">
                    Pick a common question or ask anything in your own words.
                  </p>
                </div>

                <div className="mx-auto max-w-3xl">
                  <div className="flex flex-wrap justify-center gap-2">
                    {EXAMPLE_QUERIES.map((example, index) => {
                      const Icon = example.icon;
                      return (
                        <Button
                          key={index}
                          variant="outline"
                          size="sm"
                          className="rounded-full"
                          onClick={() => handleExampleClick(example)}
                        >
                          <Icon className="text-muted-foreground" />
                          <span>{example.text}</span>
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {messages
              .filter(
                (message) => debugMode || message.role !== "assistant-debug",
              )
              .map((message) => (
                <div key={message.id} className="flex gap-3">
                  <div className="shrink-0">
                    {message.role === "user" ? (
                      <div className="bg-muted text-muted-foreground grid size-8 place-items-center rounded-lg">
                        <User className="size-4" />
                      </div>
                    ) : (
                      <div className="bg-primary/10 text-primary grid size-8 place-items-center rounded-lg">
                        <Bot className="size-4" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="prose prose-sm max-w-none">
                      {message.isThinking ? (
                        <div className="text-muted-foreground flex items-center gap-2">
                          <div className="flex gap-1">
                            <div className="size-1.5 animate-bounce rounded-full bg-current" />
                            <div className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:0.1s]" />
                            <div className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:0.2s]" />
                          </div>
                          <span className="text-sm">{message.content}</span>
                        </div>
                      ) : (
                        <div className="text-sm leading-relaxed">
                          <MarkdownPreview
                            content={message.content}
                            className="prose prose-sm dark:prose-invert prose-headings:text-foreground prose-p:text-foreground prose-strong:text-foreground prose-code:text-foreground prose-li:text-foreground prose-blockquote:text-muted-foreground prose-a:text-primary max-w-none"
                            hideAnchors={true}
                            fontSize="text-sm"
                          />
                        </div>
                      )}
                    </div>

                    {message.queryExecuted &&
                      (message.role === "assistant-debug" || debugMode) && (
                        <div className="bg-muted/50 space-y-3 rounded-lg border p-3">
                          <div className="text-muted-foreground flex items-center gap-2 text-xs font-medium">
                            <Code className="size-3.5" />
                            SQL query executed
                          </div>
                          <pre className="bg-background text-foreground overflow-x-auto rounded-md border p-3 font-mono text-xs whitespace-pre-wrap">
                            {message.queryExecuted}
                          </pre>
                          {message.queryResults && (
                            <div className="flex items-center gap-2">
                              <div className="bg-success size-2 rounded-full"></div>
                              <span className="text-muted-foreground text-xs tabular-nums">
                                Found{" "}
                                {Array.isArray(message.queryResults)
                                  ? message.queryResults.length
                                  : 1}{" "}
                                result(s)
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                    <div className="text-muted-foreground text-xs tabular-nums">
                      {message.timestamp.toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              ))}

            {isLoading && (
              <div className="flex gap-3">
                <div className="bg-primary/10 text-primary grid size-8 shrink-0 place-items-center rounded-lg">
                  <Bot className="size-4" />
                </div>
                <div className="flex flex-1 items-center">
                  <div className="text-muted-foreground flex items-center gap-2">
                    <div className="flex gap-1">
                      <div className="size-1.5 animate-bounce rounded-full bg-current" />
                      <div className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:0.1s]" />
                      <div className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:0.2s]" />
                    </div>
                    <span className="text-sm">Processing your request…</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>

      <div className="border-t">
        <div className="mx-auto max-w-3xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask anything about your learning data…"
                aria-label="Ask the AI assistant"
                disabled={isLoading}
                className="resize-none pr-14"
                rows={2}
              />
              <Button
                onClick={handleSendMessage}
                disabled={!input.trim() || isLoading}
                size="icon"
                aria-label="Send message"
                className="absolute right-2 bottom-2"
              >
                <Send />
              </Button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground text-xs">Model</span>
                <Select
                  value={selectedModel}
                  onValueChange={setSelectedModel}
                  disabled={modelsLoading || isLoading}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-auto max-w-48 text-xs"
                    aria-label="Model"
                  >
                    <SelectValue>
                      {availableModels.find((m) => m.name === selectedModel)
                        ?.displayName ||
                        (modelsLoading ? "Loading…" : "Select model")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {availableModels.map((model) => (
                      <SelectItem key={model.name} value={model.name}>
                        <div className="flex flex-col items-start">
                          <span className="text-xs font-medium">
                            {model.displayName}
                          </span>
                          {model.description && (
                            <span className="text-muted-foreground max-w-80 text-xs break-words whitespace-pre-line">
                              {model.description}
                            </span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <p className="text-muted-foreground hidden text-xs md:block">
              <kbd className="bg-muted rounded border px-1.5 py-0.5 font-sans text-xs">
                Enter
              </kbd>{" "}
              to send,{" "}
              <kbd className="bg-muted rounded border px-1.5 py-0.5 font-sans text-xs">
                Shift + Enter
              </kbd>{" "}
              for a new line
            </p>

            <div className="flex items-center gap-2">
              <span className="text-muted-foreground text-xs">Debug</span>
              <Select
                value={debugMode ? "on" : "off"}
                onValueChange={(value) => setDebugMode(value === "on")}
              >
                <SelectTrigger
                  size="sm"
                  className="w-auto text-xs"
                  aria-label="Debug mode"
                >
                  <div className="flex items-center gap-1">
                    <SelectValue />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">
                    <div className="flex items-center gap-2">
                      <Bug className="text-muted-foreground size-3.5" />
                      <span>Off</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="on">
                    <div className="flex items-center gap-2">
                      <Bug className="text-warning size-3.5" />
                      <span>On</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
