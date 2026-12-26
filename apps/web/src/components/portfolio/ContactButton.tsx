"use client";

import { useState } from "react";
import { Mail } from "lucide-react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { toast } from "@tutly/ui/toast";

import { Field } from "./own/Field";

function ContactForm({
  person,
  address,
  onClose,
}: {
  person: string;
  address: string;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const send = api.profile.contact.useMutation({
    onError: (error) => toast.failed("send it", error),
  });
  if (send.isSuccess)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Sent</DialogTitle>
          <DialogDescription>
            {person} gets it by email. The answer comes to {email.trim()}.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-6">
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </>
    );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send.mutate({ address, name, email, message });
      }}
    >
      <DialogHeader>
        <DialogTitle>Write to {person}</DialogTitle>
        <DialogDescription>
          Tutly passes it on by email, with your name and address.
        </DialogDescription>
      </DialogHeader>
      <div className="mt-5 grid gap-4.5">
        <div className="grid gap-4.5 sm:grid-cols-2">
          <Field
            label="Your name"
            value={name}
            onChange={setName}
            maxLength={80}
            autoComplete="name"
            required
          />
          <Field
            label="Your email"
            type="email"
            value={email}
            onChange={setEmail}
            maxLength={200}
            autoComplete="email"
            required
          />
        </div>
        <Field
          label="Message"
          value={message}
          onChange={setMessage}
          minLength={10}
          maxLength={2000}
          rows={5}
          required
        />
      </div>
      <DialogFooter className="mt-6">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={send.isPending}>
          {send.isPending ? "Sending" : "Send"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ContactButton({
  person,
  address,
  variant,
}: {
  /** The first name. */
  person: string;
  address: string;
  variant?: "secondary";
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <Button variant={variant} onClick={() => setIsOpen(true)}>
        <Mail />
        Contact
      </Button>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-120">
        <ContactForm
          person={person}
          address={address}
          onClose={() => setIsOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
