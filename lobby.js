import { roster, series } from "./roster.js";
import { setSound, musicPhase } from "./audio.js";
const $ = (s) => document.querySelector(s),
  dialog = $("#dialog"),
  body = $("#dialogBody"),
  featured = [0, 20, 40, 60],
  colors = ["#f4a366", "#ff867b", "#79baff", "#b89aff"];
let players = 1,
  picks = [0, 20, 40, 60, 1, 21],
  sound = false,
  running = false,
  engine,
  busy = false;
const options = (selected) =>
  series
    .map(
      (s, j) =>
        '<optgroup label="' +
        s +
        '">' +
        roster
          .filter((f) => f.series === j)
          .map(
            (f) =>
              '<option value="' +
              f.id +
              '" ' +
              (selected === f.id ? "selected" : "") +
              ">" +
              f.name +
              "</option>",
          )
          .join("") +
        "</optgroup>",
    )
    .join("");
function modal(html) {
  body.innerHTML = html;
  if (!dialog.open) dialog.showModal();
}
function renderHome() {
  $("#modeText").textContent =
    players === 1
      ? "Solo vs. villain"
      : players % 2
        ? "Odd-player clash"
        : "Versus bracket";
  $("#playerText").textContent = players + " local";
  $("#chosenText").textContent = roster[picks[0]].name;
  $("#cards").innerHTML = featured
    .map((id, i) => {
      let f = roster[id],
        sel = picks[0] === id;
      return (
        '<button class="card ' +
        (sel ? "selected" : "") +
        '" data-id="' +
        id +
        '" style="--accent:' +
        colors[i] +
        '"><img class="portrait" src="face' +
        i +
        '.webp" alt=""><div class="cardFoot"><span class="tag">' +
        series[i].toUpperCase() +
        "</span><h3>" +
        f.name +
        "</h3></div>" +
        (sel ? '<span class="sel">✓ P1 SELECTED</span>' : "") +
        "</button>"
      );
    })
    .join("");
}
function showRoster(open) {
  $("#allFighters").hidden = !open;
  $("#featured").hidden = open;
  $(".hero").hidden = open;
  $(".infobar").hidden = open;
  $("#lobbyNav").classList.toggle("active", !open);
  $("#rosterNav").classList.toggle("active", open);
  if (open) renderGrid();
  window.scrollTo(0, 0);
}
function renderGrid() {
  let list = roster.filter(
    (f) =>
      ($("#filter").value === "" || String(f.series) === $("#filter").value) &&
      ($("#side").value === "All fighters" ||
        f.villain === ($("#side").value === "Villains")) &&
      (f.name + " " + f.move)
        .toLowerCase()
        .includes($("#query").value.trim().toLowerCase()),
  );
  $("#grid").innerHTML =
    list
      .map(
        (f) =>
          '<button class="row ' +
          (picks[0] === f.id ? "chosen" : "") +
          '" data-id="' +
          f.id +
          '"><span class="meta">' +
          series[f.series] +
          " · " +
          (f.villain ? "VILLAIN" : "HERO") +
          "</span><strong>" +
          f.name +
          "</strong><small>" +
          f.move +
          "</small></button>",
      )
      .join("") || "<p>No fighters match this search.</p>";
}
function fighter(id) {
  let f = roster[id];
  modal(
    '<div class="eyebrow plain">' +
      series[f.series].toUpperCase() +
      " · " +
      (f.villain ? "VILLAIN" : "HERO") +
      "</div><h2>" +
      f.name +
      "</h2>" +
      (id === 20
        ? '<a class="turnaround" href="luffy-turnaround.webp" target="_blank"><img src="luffy-turnaround.webp" alt="Luffy turnaround showing his open red jacket, cuffed shorts and back-mounted straw hat"><span>Open full turnaround ↗</span></a>'
        : "") +
      "<h3>" +
      f.move +
      "</h3><p>" +
      {
        wave: "A travelling energy wave",
        rush: "A lunging close-range attack",
        nova: "An expanding shockwave around the fighter",
        field: "A delayed strike at the locked target’s position",
        burst: "Three rapid energy shots",
      }[f.kind] +
      " with " +
      f.range +
      ' units of reach. A full signature hit deals 900 base damage.</p><button class="primary" id="pick">Select for player 1</button>',
  );
  $("#pick").onclick = () => {
    picks[0] = id;
    dialog.close();
    renderHome();
    renderGrid();
  };
}
const controls = [
  ["Move", "W A S D", "Arrow keys", "Left stick"],
  ["Four-hit basic combo", "Left-click once", "—", "—"],
  ["Light / heavy", "J / K or right-click for heavy", "1 / 2", "A / B"],
  ["Signature / pulse", "E / Q", "4 / 5", "X / Y"],
  ["Ultimate", "R", "6", "RT"],
  ["Dash", "Space", "0", "LB"],
  ["Unite", "F", "3", "RB"],
];
function controlsModal() {
  modal(
    '<div class="eyebrow plain">BATTLE MANUAL</div><h2>Controls</h2><p>Move relative to your camera. Fighters automatically lock onto their duel opponent.</p><table class="controlTable"><tr><th>Action</th><th>P1</th><th>P2¹</th><th>Pad</th></tr>' +
      controls
        .map(
          (row) =>
            "<tr>" + row.map((c) => "<td>" + c + "</td>").join("") + "</tr>",
        )
        .join("") +
      '</table><p>¹ P2 uses the number row or numpad with Num Lock. P3–P6 use standard gamepads in connection order. Press a button on each pad before play.</p><p>Light 300 · Heavy 600 · Signature 900 · Pulse 700 · Ultimate 1,500. A combo scales to 100%, 85%, then 70%. The mouse combo finishes with a fourth-hit knockdown. Other combos knock down on hit three.</p><p>At 100% Unite, press F to recover 1,500 HP and strike a nearby opponent for 1,200. Esc pauses the match.</p><p><a href="guide.xml" target="_blank">Full game guide and 80-fighter move list ↗</a></p>',
  );
}
function setup() {
  let draft = players,
    choices = [...picks];
  function draw() {
    modal(
      '<div class="eyebrow plain">LOCAL MULTIPLAYER</div><h2>Match setup</h2><p>Play simultaneous elimination duels. With an odd count, one villain joins the opening round to face the last player.</p><label>Local players<select id="count">' +
        [1, 2, 3, 4, 5, 6]
          .map(
            (n) =>
              "<option " +
              (n === draft ? "selected" : "") +
              ">" +
              n +
              "</option>",
          )
          .join("") +
        '</select></label><div class="slots">' +
        choices
          .slice(0, draft)
          .map(
            (p, i) =>
              "<label>Player " +
              (i + 1) +
              " · " +
              (i < 2 ? "keyboard" : "gamepad " + (i - 1)) +
              '<select data-slot="' +
              i +
              '">' +
              options(p) +
              "</select></label>",
          )
          .join("") +
        "</div><p>" +
        (draft > 2
          ? "Connect " +
            (draft - 2) +
            " standard gamepad" +
            (draft > 3 ? "s" : "") +
            " and press a button on each."
          : "One shared keyboard supports two players.") +
        '</p><button class="primary" id="save">Save match setup</button>',
    );
    $("#count").onchange = (e) => {
      draft = +e.target.value;
      draw();
    };
    body
      .querySelectorAll("[data-slot]")
      .forEach(
        (el) => (el.onchange = () => (choices[+el.dataset.slot] = +el.value)),
      );
    $("#save").onclick = () => {
      players = draft;
      picks = choices;
      renderHome();
      dialog.close();
    };
  }
  draw();
}
function pauseMenu(result) {
  modal(
    '<div class="eyebrow plain">' +
      (result ? "MATCH RESULT" : "MATCH MENU") +
      "</div><h2>" +
      (result || "Paused") +
      "</h2><p>" +
      (result ? "The bracket is complete." : "All duels are paused.") +
      '</p><div class="actions">' +
      (result
        ? '<button class="primary" id="rematch">Rematch</button>'
        : '<button class="primary" id="resume">Resume</button>') +
      '<button class="secondary" id="leave">Battle lobby</button></div>',
  );
  $("#leave").onclick = leave;
  if (result)
    $("#rematch").onclick = () => {
      leave();
      start();
    };
  else $("#resume").onclick = () => dialog.close();
}
function leave() {
  running = false;
  document.querySelector("header").inert = false;
  $("#homePage").inert = false;
  document.body.style.overflow = "";
  engine?.stop();
  $("#battle").hidden = true;
  dialog.close();
  musicPhase("lobby");
}
async function start() {
  if (busy || running) return;
  busy = true;
  $("#play").disabled = true;
  try {
    let pads = Array.from(navigator.getGamepads?.() || []).filter(
      (p) => p && p.mapping === "standard",
    );
    if (players - 2 > pads.length) {
      modal(
        "<h2>Gamepads needed</h2><p>This match needs " +
          (players - 2) +
          " active standard gamepad(s). Detected " +
          pads.length +
          '. Connect each pad and press a button, or lower the player count.</p><button class="primary" id="adjust">Match setup</button>',
      );
      $("#adjust").onclick = setup;
      return;
    }
    const game = await import("./game.js");
    $("#battle").hidden = false;
    engine = game.begin({
      picks: picks.slice(0, players),
      pads: pads.map((p) => p.index),
      onFinish: (t) => pauseMenu(t),
      onPause: () => pauseMenu(),
    });
    running = true;
    document.querySelector("header").inert = true;
    $("#homePage").inert = true;
    document.body.style.overflow = "hidden";
    musicPhase("battle");
  } catch (e) {
    $("#battle").hidden = true;
    modal(
      "<h2>Arena unavailable</h2><p>The arena could not start. Reload the page to try again.</p>",
    );
    console.error(e);
  } finally {
    busy = false;
    $("#play").disabled = false;
  }
}
dialog.addEventListener("cancel", (e) => {
  if (running && engine?.ended) e.preventDefault();
});
dialog.addEventListener("close", () => {
  if (running && !engine?.ended) engine?.resume();
});
$(".close").onclick = () => {
  if (running && engine?.ended) leave();
  else dialog.close();
};
$("#pause").onclick = () => engine?.pause();
$("#play").onclick = start;
$("#setup").onclick = setup;
$("#controlsNav").onclick = controlsModal;
$("#home").onclick =
  $("#back").onclick =
  $("#lobbyNav").onclick =
    () => showRoster(false);
$("#all").onclick = $("#rosterNav").onclick = () => showRoster(true);
$("#filter").innerHTML =
  '<option value="">All franchises</option>' +
  series.map((s, i) => '<option value="' + i + '">' + s + "</option>").join("");
$("#query").oninput = $("#side").onchange = $("#filter").onchange = renderGrid;
for (const id of ["#cards", "#grid"])
  $(id).onclick = (e) => {
    let b = e.target.closest("[data-id]");
    if (b) fighter(+b.dataset.id);
  };
$("#music").onclick = async () => {
  sound = await setSound(!sound);
  $("#music span").textContent = "Sound " + (sound ? "on" : "off");
  $("#music").setAttribute("aria-pressed", sound);
};
renderHome();
