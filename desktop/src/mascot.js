// Floating mascot: click to open the chat panel, drag to move, right-click for the menu.
const btn = document.getElementById("pip");
const img = document.getElementById("img");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const SRC = {
  idle: "../../public/mascot.png",
  working: "../../public/working.gif",
  excited: "../../public/excited.gif",
};

function setMood(m) {
  const mood = SRC[m] ? m : "idle";
  img.src = reduce.matches ? SRC.idle : SRC[mood];
  img.classList.toggle("idle", mood === "idle");
}
setMood("idle");
window.pip.onMood(setMood);

let start = null;
let moved = false;

btn.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  start = { x: e.screenX, y: e.screenY };
  moved = false;
  btn.setPointerCapture(e.pointerId);
  window.pip.dragStart(e.clientX, e.clientY);
});

btn.addEventListener("pointermove", (e) => {
  if (start && Math.hypot(e.screenX - start.x, e.screenY - start.y) > 3) moved = true;
});

function endDrag() {
  if (!start) return;
  start = null;
  window.pip.dragEnd();
}
btn.addEventListener("pointerup", endDrag);
btn.addEventListener("lostpointercapture", endDrag); // e.g. the OS interrupts the drag: stop following the cursor

btn.addEventListener("click", () => {
  if (moved) {
    moved = false;
    return;
  }
  window.pip.toggle();
});

btn.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  window.pip.menu();
});
