import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";
(() => {
  const game = new Chess(),
    board = document.getElementById("board"),
    files = "abcdefgh";
  const symbols = {
    wk: "♔",
    wq: "♕",
    wr: "♖",
    wb: "♗",
    wn: "♘",
    wp: "♙",
    bk: "♚",
    bq: "♛",
    br: "♜",
    bb: "♝",
    bn: "♞",
    bp: "♟",
  };
  let selected = null,
    legal = [],
    flipped = false,
    mode = "cpu",
    thinking = false,
    lastMove = null,
    history = [];
  const $ = (id) => document.getElementById(id);
  function sound(type) {
    if ($("sound").value === "off") return;
    try {
      const c = new (window.AudioContext || window.webkitAudioContext)(),
        o = c.createOscillator(),
        g = c.createGain();
      o.connect(g);
      g.connect(c.destination);
      let f =
        type === "capture"
          ? 190
          : type === "check"
            ? 520
            : type === "win"
              ? 740
              : 360;
      o.frequency.value = f;
      o.type = type === "capture" ? "triangle" : "sine";
      g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, c.currentTime + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.22);
      o.start();
      o.stop(c.currentTime + 0.23);
      setTimeout(() => c.close(), 400);
    } catch (e) {}
  }
  function squareName(r, c) {
    return files[c] + (8 - r);
  }
  function render() {
    board.innerHTML = "";
    const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7],
      cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const checkSq = game.isCheck() ? findKing(game.turn()) : null;
    rows.forEach((r, ri) =>
      cols.forEach((c, ci) => {
        const sq = squareName(r, c),
          p = game.get(sq),
          el = document.createElement("div");
        el.className = "square " + ((r + c) % 2 === 0 ? "light" : "dark");
        el.dataset.square = sq;
        if (selected === sq) el.classList.add("selected");
        if (lastMove && (lastMove.from === sq || lastMove.to === sq))
          el.classList.add("last");
        if (checkSq === sq) el.classList.add("check");
        if (ci === 0) {
          let a = document.createElement("span");
          a.className = "coord rank";
          a.textContent = 8 - r;
          el.append(a);
        }
        if (ri === 7) {
          let a = document.createElement("span");
          a.className = "coord file";
          a.textContent = files[c];
          el.append(a);
        }
        if (p) {
          let piece = document.createElement("span");
          piece.className = "piece " + (p.color === "w" ? "white" : "black");
          piece.textContent = symbols[p.color + p.type];
          el.append(piece);
        }
        if (legal.some((m) => m.to === sq)) {
          let mark = document.createElement("span");
          mark.className = p ? "capture-ring" : "dot";
          el.append(mark);
        }
        el.addEventListener("click", () => onSquare(sq));
        board.append(el);
      }),
    );
    updatePanels();
  }
  function findKing(color) {
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        let s = squareName(r, c),
          p = game.get(s);
        if (p && p.type === "k" && p.color === color) return s;
      }
    return null;
  }
  function onSquare(sq) {
    if (
      game.isGameOver() ||
      thinking ||
      (mode === "cpu" && game.turn() === "b")
    )
      return;
    const p = game.get(sq);
    if (selected && legal.some((m) => m.to === sq)) {
      makeMove(selected, sq);
      return;
    }
    if (p && p.color === game.turn()) {
      selected = sq;
      legal = game.moves({ square: sq, verbose: true });
      render();
      return;
    }
    selected = null;
    legal = [];
    render();
  }
  function makeMove(from, to) {
    let promotion = "q";
    const piece = game.get(from);
    if (piece && piece.type === "p" && (to[1] === "8" || to[1] === "1")) {
      let answer = prompt(
        "Promosi pion: ketik q (menteri), r (benteng), b (gajah), atau n (kuda).",
        "q",
      );
      promotion = (
        ["q", "r", "b", "n"].includes((answer || "q").toLowerCase())
          ? answer || "q"
          : "q"
      ).toLowerCase();
    }
    const before = game.get(to),
      move = game.move({ from, to, promotion });
    if (!move) return;
    lastMove = { from, to };
    selected = null;
    legal = [];
    history.push(move);
    sound(before ? "capture" : game.isCheck() ? "check" : "move");
    render();
    if (game.isGameOver()) {
      finish();
      return;
    }
    if (mode === "cpu" && game.turn() === "b") setTimeout(computerMove, 520);
  }
  function computerMove() {
    if (game.isGameOver() || mode !== "cpu") return;
    thinking = true;
    updatePanels();
    const moves = game.moves({ verbose: true }),
      level = $("difficulty").value;
    const value = { p: 10, n: 31, b: 33, r: 50, q: 90, k: 900 };
    function score(m) {
      let s =
        (m.captured ? value[m.captured] * 1.15 : 0) +
        (m.promotion ? value[m.promotion] : 0) +
        (m.san.includes("+") ? 22 : 0) +
        (m.san.includes("#") ? 10000 : 0);
      if (level !== "easy") {
        let center =
          3.5 -
          Math.abs(3.5 - "abcdefgh".indexOf(m.to[0])) +
          3.5 -
          Math.abs(3.5 - (Number(m.to[1]) - 1));
        s += center * 1.4;
        if (m.piece === "n" || m.piece === "b") s += 2;
      }
      return (
        s +
        Math.random() * (level === "hard" ? 1.2 : level === "normal" ? 8 : 30)
      );
    }
    moves.sort((a, b) => score(b) - score(a));
    let chosen =
      level === "easy"
        ? moves[
            Math.floor(
              Math.random() *
                Math.min(
                  moves.length,
                  Math.max(1, Math.ceil(moves.length * 0.65)),
                ),
            )
          ]
        : moves[0];
    const result = game.move(chosen);
    history.push(result);
    lastMove = { from: result.from, to: result.to };
    thinking = false;
    sound(result.captured ? "capture" : game.isCheck() ? "check" : "move");
    render();
    if (game.isGameOver()) finish();
  }
  function updatePanels() {
    const turn = game.turn(),
      check = game.isCheck(),
      over = game.isGameOver();
    $("statusTitle").textContent = over
      ? "Permainan selesai"
      : (turn === "w" ? "Giliran Putih" : "Giliran Hitam") +
        (check ? " — SKAK!" : "");
    $("statusText").textContent = over
      ? "Lihat hasil pertandingan di layar."
      : check
        ? "Raja sedang diserang. Kamu harus menyelamatkannya!"
        : thinking
          ? "Komputer sedang berpikir…"
          : "Pilih bidak, lalu pilih kotak tujuan yang disorot.";
    $("topTurn").textContent = turn === "w" ? "TO MOVE" : "WAITING";
    $("bottomTurn").textContent = turn === "b" ? "TO MOVE" : "WAITING";
    $("topName").textContent = mode === "cpu" ? "Kamu (Putih)" : "Pemain Putih";
    $("bottomName").textContent =
      mode === "cpu" ? "Komputer (Hitam)" : "Pemain Hitam";
    $("undo").disabled = history.length === 0 || thinking;
    const hist = game.history();
    let out = "";
    for (let i = 0; i < hist.length; i += 2) {
      out += `<div class="move-row"><span class="move-num">${i / 2 + 1}.</span><span class="move-san">${hist[i] || ""}</span><span class="move-san ${i + 1 === hist.length - 1 ? "latest" : ""}">${hist[i + 1] || ""}</span></div>`;
    }
    $("moves").innerHTML =
      out ||
      '<div style="color:#7f9186;font-size:11px;padding:8px">Belum ada langkah.</div>';
    $("moves").scrollTop = $("moves").scrollHeight;
  }
  function finish() {
    let title, text, icon;
    if (game.isCheckmate()) {
      title = "CHECKMATE";
      let winner = game.turn() === "w" ? "Hitam" : "Putih";
      text =
        winner +
        (mode === "cpu" && winner === "Hitam" ? " (Komputer)" : "") +
        " memenangkan pertandingan!";
      icon = winner === "Putih" ? "♔" : "♚";
      sound(mode === "cpu" && winner === "Hitam" ? "move" : "win");
      if (mode === "cpu" && winner === "Putih") confetti();
    } else {
      title = "PERTANDINGAN SERI";
      text = "Tidak ada pemenang kali ini. Mainkan kembali!";
      icon = "½";
      sound("move");
    }
    $("resultTitle").textContent = title;
    $("resultText").textContent = text;
    $("resultIcon").textContent = icon;
    $("overlay").classList.add("show");
  }
  function confetti() {
    for (let i = 0; i < 85; i++) {
      let e = document.createElement("i");
      e.className = "confetti";
      e.style.left = Math.random() * 100 + "vw";
      e.style.background = ["#e7c878", "#f7efe0", "#80a68d", "#c96b50"][i % 4];
      e.style.animationDelay = Math.random() * 0.8 + "s";
      e.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.append(e);
      setTimeout(() => e.remove(), 4300);
    }
  }
  function reset() {
    game.reset();
    selected = null;
    legal = [];
    lastMove = null;
    history = [];
    thinking = false;
    $("overlay").classList.remove("show");
    render();
  }
  $("restart").onclick = reset;
  $("playAgain").onclick = reset;
  $("undo").onclick = () => {
    if (!history.length || thinking) return;
    game.undo();
    history.pop();
    if (mode === "cpu" && game.turn() === "b" && history.length) {
      game.undo();
      history.pop();
    }
    selected = null;
    legal = [];
    lastMove = null;
    const h = game.history({ verbose: true });
    if (h.length)
      lastMove = { from: h[h.length - 1].from, to: h[h.length - 1].to };
    render();
  };
  $("flip").onclick = () => {
    flipped = !flipped;
    render();
  };
  $("vsCpu").onclick = () => {
    mode = "cpu";
    $("vsCpu").classList.add("active");
    $("vsHuman").classList.remove("active");
    reset();
  };
  $("vsHuman").onclick = () => {
    mode = "human";
    $("vsHuman").classList.add("active");
    $("vsCpu").classList.remove("active");
    reset();
  };
  render();
})();
