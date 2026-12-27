// A classic script of its own: the CSP allows no inline one, and the module bundle runs after the
// first paint. The main process has already made this query answer with the saved choice.
document.documentElement.classList.toggle("dark", matchMedia("(prefers-color-scheme: dark)").matches);
