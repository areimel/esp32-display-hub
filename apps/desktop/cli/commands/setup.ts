import { lstat, mkdir, readFile, readlink, rmdir, symlink, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { type Context, type Group, type Output } from "../command.ts";
import skill from "../skill.md?raw";

const MARKER = skill.split("\n").find((line) => line.startsWith("<!-- Installed by dhub setup."))!;

/** What is at a path: nothing, what setup made, or something of the person's that must stay. */
type Found = "nothing" | "ours" | { other: string };

const missing = (error: unknown): null => {
  if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
  throw error;
};

async function findLink(link: string, launcher: string): Promise<Found> {
  const stats = await lstat(link).catch(missing);
  if (!stats) return "nothing";
  if (!stats.isSymbolicLink()) return { other: `${link} is a file of its own, not a link made by dhub setup.` };
  const target = resolve(dirname(link), await readlink(link));
  return target === launcher ? "ours" : { other: `${link} is a link to ${target}, not to ${launcher}.` };
}

async function findSkill(path: string): Promise<Found> {
  const stats = await lstat(path).catch(missing);
  if (!stats) return "nothing";
  const marked = stats.isFile() && (await readFile(path, "utf8")).split("\n").includes(MARKER);
  return marked ? "ours" : { other: `${path} was not written by dhub setup.` };
}

async function places({ io }: Context) {
  const launcher = io.env["DHUB_LAUNCHER"];
  if (!launcher) {
    throw new Error("This copy of dhub does not know its launcher (DHUB_LAUNCHER). Run setup with the installed dhub or the repository's launcher.");
  }
  const home = io.env["HOME"] || homedir();
  const link = join(home, ".local", "bin", "dhub");
  const claude = join(home, ".claude");
  const file = join(claude, "skills", "display-hub", "SKILL.md");
  const target = resolve(launcher);
  const found = { link: await findLink(link, target), skill: await findSkill(file) };
  return { home, link, claude, file, target, found };
}

async function remove(context: Context): Promise<Output> {
  const { link, file, found } = await places(context);
  const removed: string[] = [];
  const kept: string[] = [];
  for (const [path, what] of [[link, found.link], [file, found.skill]] as const) {
    if (what === "ours") {
      await unlink(path);
      removed.push(path);
    } else if (what !== "nothing") kept.push(what.other);
  }
  // Only when it is empty: anything else in it is not ours.
  if (removed.includes(file)) await rmdir(dirname(file)).catch(() => undefined);
  const text = [removed.length ? `Removed ${removed.join(" and ")}.` : "There was nothing of ours to remove.", ...kept.map((k) => `Left alone: ${k}`)];
  return { json: { removed, kept }, text: text.join("\n") };
}

async function install(context: Context): Promise<Output> {
  const { home, link, claude, file, target, found } = await places(context);
  if (!(await lstat(target).catch(missing))) throw new Error(`The launcher ${target} does not exist.`);
  // Both are looked at before either is written, so a refusal changes nothing.
  for (const what of [found.link, found.skill]) {
    if (typeof what === "object") throw new Error(`${what.other} Nothing was changed. Move it away and run setup again.`);
  }
  if (found.link === "nothing") {
    await mkdir(dirname(link), { recursive: true });
    await symlink(target, link);
  }
  const hasClaude = Boolean(await lstat(claude).catch(missing));
  if (hasClaude) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, skill);
  }
  const onPath = (context.io.env["PATH"] ?? "").split(":").some((folder) => folder && resolve(folder) === join(home, ".local", "bin"));
  const text = [
    `Linked ${link} to ${target}.`,
    hasClaude ? `Wrote the Claude Code skill to ${file}.` : `No ${claude} folder, so no Claude Code skill was written. Other agents can use: dhub guide`,
    ...(onPath ? [] : [`${dirname(link)} is not on your PATH. Add it, or run ${link} by its full path.`]),
  ];
  return { json: { link, launcher: target, skill: hasClaude ? file : null, onPath }, text: text.join("\n") };
}

export const setup: Group = {
  title: "Setup",
  commands: [
    {
      name: "setup", flags: "[--remove]", summary: "Install the dhub command and the Claude Code skill",
      options: { remove: { type: "boolean" } },
      run: (context) => (context.flag("remove") ? remove(context) : install(context)),
    },
  ],
};
