import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type TextLinkProps = { children: ReactNode; className?: string } & (
  | { to: "/invoices" }
  | { to: "/studio"; search: { invoice: string } }
);

export function TextLink(props: TextLinkProps) {
  const content = <>{props.children}<ChevronRight size={14} aria-hidden="true" /></>;
  const className = cn("text-link", props.className);
  return props.to === "/studio"
    ? <Link to={props.to} search={props.search} className={className}>{content}</Link>
    : <Link to={props.to} className={className}>{content}</Link>;
}
