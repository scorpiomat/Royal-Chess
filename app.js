import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

(() => {
  const game = new Chess();
  const board = document.getElementById("board");
  const files = "abcdefgh";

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

  const $ = (id) => document.getElementById(id);
  const difficulty = $("difficulty");

  let selected = null;
  let legal = [];
  let flipped = false;
  let mode = "cpu";
  let thinking = false;
  let lastMove = null;
  let history = [];
  let engine = null;
  let engineReady = false;
  let engineFailed = false;
  let engineBusy = false;
  let pendingComputerMove = false;
  let gameToken = 0;

  // =====================================
  // STOCKFISH 19 LITE SINGLE
  // MENGGUNAKAN FILE LOKAL
  // =====================================

  function initEngine() {
    try {
      engine = new Worker(
        new URL(
          "./stockfish/stockfish-19-lite-single.js",
          import.meta.url
        )
      );

      engine.onmessage = (event) => {
        const line = String(event.data || "");

        // Stockfish siap menerima perintah UCI
        if (line === "uciok") {
          engine.postMessage("isready");
          return;
        }

        // Stockfish selesai melakukan inisialisasi
        if (line === "readyok") {
          engineReady = true;
          engineFailed = false;

          updatePanels();

          // Jika pemain sudah bergerak saat mesin dimuat,
          // komputer langsung mulai berpikir.
          if (
            pendingComputerMove &&
            mode === "cpu" &&
            game.turn() === "b"
          ) {
            computerMove();
          }

          return;
        }

        // Menerima hasil langkah terbaik dari Stockfish
        if (line.startsWith("bestmove")) {
          const parts = line.trim().split(/\s+/);
          const bestMove = parts[1];

          engineBusy = false;

          if (
            bestMove &&
            bestMove !== "(none)" &&
            mode === "cpu" &&
            game.turn() === "b" &&
            thinking
          ) {
            const from = bestMove.substring(0, 2);
            const to = bestMove.substring(2, 4);
            const promotion = bestMove[4] || "q";

            const result = game.move({
              from,
              to,
              promotion,
            });

            if (result) {
              history.push(result);

              lastMove = {
                from: result.from,
                to: result.to,
              };

              thinking = false;

              sound(
                result.captured
                  ? "capture"
                  : game.isCheck()
                    ? "check"
                    : "move"
              );

              render();

              if (game.isGameOver()) {
                finish();
              }

              return;
            }
          }

          thinking = false;
          updatePanels();
        }
      };

      engine.onerror = (error) => {
        console.error("Stockfish error:", error);

        engineFailed = true;
        engineReady = false;
        engineBusy = false;
        pendingComputerMove = false;
        thinking = false;

        updatePanels();
      };

      engine.postMessage("uci");

    } catch (error) {
      console.error("Gagal memuat Stockfish:", error);

      engineFailed = true;
      updatePanels();
    }
  }

  // =====================================
  // TINGKAT KESULITAN KOMPUTER
  // =====================================

  function getDepth() {
    const level = difficulty.value;

    const levels = {
      beginner: 5,
      intermediate: 8,
      advanced: 11,
      expert: 14,
      master: 17,
      grandmaster: 20,
    };

    if (Object.prototype.hasOwnProperty.call(levels, level)) {
      return levels[level];
    }

    const numericLevel = Number(level);

    if (Number.isFinite(numericLevel)) {
      return Math.max(1, Math.min(20, numericLevel));
    }

    return 12;
  }

  // =====================================
  // EFEK SUARA
  // =====================================

  function sound(type) {
    if ($("sound").value === "off") return;

    try {
      const c = new (
        window.AudioContext || window.webkitAudioContext
      )();

      const o = c.createOscillator();
      const g = c.createGain();

      o.connect(g);
      g.connect(c.destination);

      const frequency =
        type === "capture"
          ? 190
          : type === "check"
            ? 520
            : type === "win"
              ? 740
              : 360;

      o.frequency.value = frequency;
      o.type = type === "capture" ? "triangle" : "sine";

      g.gain.setValueAtTime(0.0001, c.currentTime);

      g.gain.exponentialRampToValueAtTime(
        0.12,
        c.currentTime + 0.015
      );

      g.gain.exponentialRampToValueAtTime(
        0.0001,
        c.currentTime + 0.22
      );

      o.start();
      o.stop(c.currentTime + 0.23);

      setTimeout(() => c.close(), 400);

    } catch (error) {}
  }

  // =====================================
  // NAMA KOTAK CATUR
  // =====================================

  function squareName(r, c) {
    return files[c] + (8 - r);
  }

  // =====================================
  // RENDER PAPAN CATUR
  // =====================================

  function render() {
    board.innerHTML = "";

    const rows = flipped
      ? [7, 6, 5, 4, 3, 2, 1, 0]
      : [0, 1, 2, 3, 4, 5, 6, 7];

    const cols = flipped
      ? [7, 6, 5, 4, 3, 2, 1, 0]
      : [0, 1, 2, 3, 4, 5, 6, 7];

    const checkSq = game.isCheck()
      ? findKing(game.turn())
      : null;

    rows.forEach((r, ri) => {
      cols.forEach((c, ci) => {
        const sq = squareName(r, c);
        const pieceData = game.get(sq);

        const el = document.createElement("div");

        el.className =
          "square " +
          ((r + c) % 2 === 0 ? "light" : "dark");

        el.dataset.square = sq;

        if (selected === sq) {
          el.classList.add("selected");
        }

        if (
          lastMove &&
          (lastMove.from === sq || lastMove.to === sq)
        ) {
          el.classList.add("last");
        }

        if (checkSq === sq) {
          el.classList.add("check");
        }

        if (ci === 0) {
          const rank = document.createElement("span");

          rank.className = "coord rank";
          rank.textContent = 8 - r;

          el.append(rank);
        }

        if (ri === 7) {
          const file = document.createElement("span");

          file.className = "coord file";
          file.textContent = files[c];

          el.append(file);
        }

        if (pieceData) {
          const piece = document.createElement("span");

          piece.className =
            "piece " +
            (pieceData.color === "w" ? "white" : "black");

          piece.textContent =
            symbols[pieceData.color + pieceData.type];

          el.append(piece);
        }

        if (legal.some((move) => move.to === sq)) {
          const mark = document.createElement("span");

          mark.className = pieceData
            ? "capture-ring"
            : "dot";

          el.append(mark);
        }

        el.addEventListener("click", () => onSquare(sq));

        board.append(el);
      });
    });

    updatePanels();
  }

  // =====================================
  // MENCARI POSISI RAJA
  // =====================================

  function findKing(color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = squareName(r, c);
        const piece = game.get(sq);

        if (
          piece &&
          piece.type === "k" &&
          piece.color === color
        ) {
          return sq;
        }
      }
    }

    return null;
  }

  // =====================================
  // KLIK BIDAK DAN KOTAK
  // =====================================

  function onSquare(sq) {
    if (
      game.isGameOver() ||
      thinking ||
      (mode === "cpu" && game.turn() === "b")
    ) {
      return;
    }

    const piece = game.get(sq);

    if (
      selected &&
      legal.some((move) => move.to === sq)
    ) {
      makeMove(selected, sq);
      return;
    }

    if (piece && piece.color === game.turn()) {
      selected = sq;

      legal = game.moves({
        square: sq,
        verbose: true,
      });

      render();
      return;
    }

    selected = null;
    legal = [];

    render();
  }

  // =====================================
  // PEMAIN MELAKUKAN LANGKAH
  // =====================================

  function makeMove(from, to) {
    let promotion = "q";

    const piece = game.get(from);

    if (
      piece &&
      piece.type === "p" &&
      (to[1] === "8" || to[1] === "1")
    ) {
      const answer = prompt(
        "Promosi pion: q (menteri), r (benteng), b (gajah), n (kuda).",
        "q"
      );

      const choice = (answer || "q").toLowerCase();

      promotion = ["q", "r", "b", "n"].includes(choice)
        ? choice
        : "q";
    }

    const before = game.get(to);

    const move = game.move({
      from,
      to,
      promotion,
    });

    if (!move) return;

    history.push(move);

    lastMove = { from, to };

    selected = null;
    legal = [];

    sound(
      before
        ? "capture"
        : game.isCheck()
          ? "check"
          : "move"
    );

    render();

    if (game.isGameOver()) {
      finish();
      return;
    }

    if (mode === "cpu" && game.turn() === "b") {
      setTimeout(computerMove, 250);
    }
  }

  // =====================================
  // STOCKFISH BERPIKIR
  // =====================================

  function computerMove() {
    if (
      game.isGameOver() ||
      mode !== "cpu" ||
      game.turn() !== "b"
    ) {
      return;
    }

    if (engineBusy) return;

    if (engineFailed || !engine) {
      $("statusText").textContent =
        "Stockfish gagal dimuat. Periksa file mesin catur.";

      return;
    }

    // Tunggu mesin selesai dimuat
    if (!engineReady) {
      pendingComputerMove = true;

      $("statusText").textContent =
        "Stockfish sedang dimuat. Tunggu sebentar...";

      return;
    }

    pendingComputerMove = false;

    thinking = true;
    engineBusy = true;

    updatePanels();

    const depth = getDepth();
    const fen = game.fen();

    engine.postMessage("stop");
    engine.postMessage("position fen " + fen);
    engine.postMessage("go depth " + depth);
  }

  // =====================================
  // UPDATE PANEL INFORMASI
  // =====================================

  function updatePanels() {
    const turn = game.turn();
    const check = game.isCheck();
    const over = game.isGameOver();

    let title = "Permainan berjalan";
    let message = "Pilih bidak, lalu pilih kotak tujuan.";

    if (over) {
      title = "Permainan selesai";
      message = "Lihat hasil pertandingan.";
    } else if (engineFailed) {
      title = "Mesin catur bermasalah";
      message = "Periksa file Stockfish dan muat ulang.";
    } else if (!engineReady) {
      title = "Memuat Stockfish";
      message = "Menyiapkan mesin catur...";
    } else if (thinking) {
      title = "Stockfish sedang berpikir";
      message = "Komputer sedang menganalisis posisi...";
    } else if (check) {
      title = "SKAK!";
      message = "Raja sedang diserang.";
    } else {
      title = turn === "w"
        ? "Giliran Putih"
        : "Giliran Hitam";
    }

    $("statusTitle").textContent = title;
    $("statusText").textContent = message;

    $("topTurn").textContent =
      turn === "w" ? "TO MOVE" : "WAITING";

    $("bottomTurn").textContent =
      turn === "b" ? "TO MOVE" : "WAITING";

    $("topName").textContent =
      mode === "cpu"
        ? "Kamu (Putih)"
        : "Pemain Putih";

    $("bottomName").textContent =
      mode === "cpu"
        ? "Stockfish (Hitam)"
        : "Pemain Hitam";

    $("undo").disabled =
      history.length === 0 || thinking;

    const moves = game.history();

    let output = "";

    for (let i = 0; i < moves.length; i += 2) {
      output += `
        <div class="move-row">
          <span class="move-num">${i / 2 + 1}.</span>
          <span class="move-san">${moves[i] || ""}</span>
          <span class="move-san ${
            i + 1 === moves.length - 1 ? "latest" : ""
          }">${moves[i + 1] || ""}</span>
        </div>
      `;
    }

    $("moves").innerHTML =
      output ||
      '<div style="color:#7f9186;font-size:11px;padding:8px">Belum ada langkah.</div>';

    $("moves").scrollTop = $("moves").scrollHeight;
  }

  // =====================================
  // HASIL PERTANDINGAN
  // =====================================

  function finish() {
    let title;
    let text;
    let icon;

    if (game.isCheckmate()) {
      title = "CHECKMATE";

      const winner =
        game.turn() === "w" ? "Hitam" : "Putih";

      text =
        winner +
        (mode === "cpu" && winner === "Hitam"
          ? " (Stockfish)"
          : "") +
        " memenangkan pertandingan!";

      icon = winner === "Putih" ? "♔" : "♚";

      sound("win");

      if (mode === "cpu" && winner === "Putih") {
        confetti();
      }

    } else {
      title = "PERTANDINGAN SERI";
      text =
        "Tidak ada pemenang kali ini. Mainkan kembali!";

      icon = "½";

      sound("move");
    }

    $("resultTitle").textContent = title;
    $("resultText").textContent = text;
    $("resultIcon").textContent = icon;

    $("overlay").classList.add("show");
  }

  // =====================================
  // EFEK KEMENANGAN
  // =====================================

  function confetti() {
    for (let i = 0; i < 85; i++) {
      const el = document.createElement("i");

      el.className = "confetti";

      el.style.left = Math.random() * 100 + "vw";

      el.style.background = [
        "#e7c878",
        "#f7efe0",
        "#80a68d",
        "#c96b50",
      ][i % 4];

      el.style.animationDelay =
        Math.random() * 0.8 + "s";

      el.style.transform =
        `rotate(${Math.random() * 360}deg)`;

      document.body.append(el);

      setTimeout(() => el.remove(), 4300);
    }
  }

  // =====================================
  // RESET / GAME BARU
  // =====================================

  function reset() {
    gameToken++;

    game.reset();

    selected = null;
    legal = [];
    lastMove = null;
    history = [];

    thinking = false;
    engineBusy = false;
    pendingComputerMove = false;

    if (engine && engineReady) {
      engine.postMessage("stop");
    }

    $("overlay").classList.remove("show");

    render();
  }

  // =====================================
  // TOMBOL GAME BARU
  // =====================================

  $("restart").onclick = reset;
  $("playAgain").onclick = reset;

  // =====================================
  // TOMBOL UNDO
  // =====================================

  $("undo").onclick = () => {
    if (!history.length || thinking) return;

    gameToken++;

    if (engine && engineReady) {
      engine.postMessage("stop");
    }

    engineBusy = false;
    thinking = false;
    pendingComputerMove = false;

    game.undo();
    history.pop();

    if (
      mode === "cpu" &&
      game.turn() === "b" &&
      history.length
    ) {
      game.undo();
      history.pop();
    }

    selected = null;
    legal = [];
    lastMove = null;

    const previous = game.history({
      verbose: true,
    });

    if (previous.length) {
      const last = previous[previous.length - 1];

      lastMove = {
        from: last.from,
        to: last.to,
      };
    }

    render();
  };

  // =====================================
  // PUTAR PAPAN CATUR
  // =====================================

  $("flip").onclick = () => {
    flipped = !flipped;
    render();
  };

  // =====================================
  // MODE VS KOMPUTER
  // =====================================

  $("vsCpu").onclick = () => {
    mode = "cpu";

    $("vsCpu").classList.add("active");
    $("vsHuman").classList.remove("active");

    reset();
  };

  // =====================================
  // MODE DUA PEMAIN
  // =====================================

  $("vsHuman").onclick = () => {
    mode = "human";

    $("vsHuman").classList.add("active");
    $("vsCpu").classList.remove("active");

    reset();
  };

  // =====================================
  // PILIH TINGKAT KESULITAN
  // =====================================

  difficulty.addEventListener("change", () => {
    updatePanels();
  });

  // =====================================
  // MULAI PERMAINAN
  // =====================================

  render();
  initEngine();

})();