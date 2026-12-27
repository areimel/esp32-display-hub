import { Component, type ReactNode } from "react";
import { Button } from "@/ui/button";

/** A page that throws is replaced by a message; the title bar and nav stay usable. Key it by page so navigating recovers. */
export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="font-display text-2xl">This page hit a problem</p>
        <Button variant="outline" onClick={() => this.setState({ failed: false })}>Try again</Button>
      </div>
    );
  }
}
