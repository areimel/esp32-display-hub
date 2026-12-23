const main = document.querySelector("main");
const cards = new Map();

const element = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const post = (path, body) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function card(state) {
  const { id, panel, buttons } = state;
  const canvas = element("canvas", { width: panel.w, height: panel.h });
  const code = element("div", { className: "code" });
  const link = element("p", { className: "link" });
  const rows = Array.from({ length: buttons }, (_, button) =>
    element("div", {}, [
      `Button ${button + 1}`,
      ...["single", "double", "long"].map((gesture) =>
        element("button", { textContent: gesture, onclick: () => post("/press", { id, button, gesture }) })),
    ]));
  rows.push(element("div", {}, [element("button", { textContent: "forget pairing", onclick: () => post("/reset", { id }) })]));
  const root = element("section", { id: `d${id}`, className: panel.round ? "round" : "" }, [
    element("h2", { textContent: `${state.model} · ${panel.w}×${panel.h}${panel.mono ? " mono" : ""}` }),
    link,
    element("div", { className: "bezel" }, [canvas, code]),
    element("div", { className: "controls" }, rows),
  ]);
  main.append(root);
  return { root, canvas, code, link };
}

const events = new EventSource("events");

events.addEventListener("state", (event) => {
  const state = JSON.parse(event.data);
  if (!cards.has(state.id)) cards.set(state.id, card(state));
  const { root, canvas, code, link } = cards.get(state.id);
  const status = state.connected ? "connected" : state.paired ? "paired, no app" : "waiting to pair";
  link.textContent = `:${state.port} · ${status} · frames: ${state.frames}`;
  link.title = state.lastFault ?? "";
  code.textContent = state.pairingCode ?? "";
  root.classList.toggle("identify", state.identifying);
  // The default brightness (128) and above show true colours; only lower values dim.
  canvas.style.filter = `brightness(${Math.min(1, 0.3 + state.brightness / 180)})`;
});

events.addEventListener("frame", (event) => {
  const { id, png } = JSON.parse(event.data);
  const image = new Image();
  image.onload = () => cards.get(id)?.canvas.getContext("2d").drawImage(image, 0, 0);
  image.src = `data:image/png;base64,${png}`;
});
