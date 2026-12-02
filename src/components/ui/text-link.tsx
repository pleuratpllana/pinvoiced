import type { ComponentProps } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type TextLinkProps = ComponentProps<typeof Link>;

export function TextLink({ children, className, ...props }: TextLinkProps) {
  return <Link {...props} className={cn("text-link", className)}>
    {children}
    <ChevronRight size={14} aria-hidden="true" />
  </Link>;
}
