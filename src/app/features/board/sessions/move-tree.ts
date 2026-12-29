import { Chess, Move } from 'chess.js';

/** Upper bound for the length of a stored comment, applied after normalization. */
const MAX_COMMENT_LENGTH = 500;

const HEADER = /^\s*\[(\w+)\s+"((?:\\.|[^"\\])*)"\s*\]/;
// Comments, variation brackets, annotation glyphs, move numbers, results and moves.
const TOKEN = /\{[^}]*\}|;[^\n]*|[()]|\$\d+|\d+\.+|1-0|0-1|1\/2-1\/2|\*|[^\s(){};$*]+|\S/g;
const NOT_A_MOVE = /^(;.*|\$\d+|\d+\.*|\.+|1-0|0-1|1\/2-1\/2|\*)$/;

/** A position of a game tree, identified by the move that leads to it. */
export interface MoveNode {
  readonly id: number;
  /** `null` only for the root, which stands for the starting position. */
  readonly move: Move | null;
  readonly parent: MoveNode | null;
  /** Continuations; the first one is the main line, the others are variations. */
  readonly children: MoveNode[];
  comment: string;
}

/** A game with all its variations. */
export class MoveTree {
  // Shared by all trees, so that an id never means a move of an earlier game.
  private static nextId = 1;
  readonly root: MoveNode = { id: 0, move: null, parent: null, children: [], comment: '' };

  constructor(
    readonly startFen = new Chess().fen(),
    readonly headers: Record<string, string> = {},
  ) {}

  /** Returns the continuation of `parent` with this move, adding it as the last one if it is new. */
  add(parent: MoveNode, move: Move): MoveNode {
    const existing = parent.children.find((child) => child.move!.lan === move.lan);
    if (existing) return existing;
    const node: MoveNode = { id: MoveTree.nextId++, move, parent, children: [], comment: '' };
    parent.children.push(node);
    return node;
  }

  /** The nodes from the first move up to and including `node`; empty for the root. */
  path(node: MoveNode): MoveNode[] {
    const path: MoveNode[] = [];
    for (let current = node; current.parent; current = current.parent) path.unshift(current);
    return path;
  }

  find(id: number): MoveNode | undefined {
    const open = [this.root];
    for (let node = open.pop(); node; node = open.pop()) {
      if (node.id === id) return node;
      open.push(...node.children);
    }
    return undefined;
  }

  /** Every complete line from the first move to the end of a branch. */
  lines(): Move[][] {
    const lines: Move[][] = [];
    const walk = (node: MoveNode, moves: Move[]) => {
      if (!node.children.length && moves.length) lines.push(moves);
      for (const child of node.children) walk(child, [...moves, child.move!]);
    };
    walk(this.root, []);
    return lines;
  }
}

/** Makes text safe for a PGN comment: no braces, collapsed whitespace, trimmed and length-limited. */
export function normalizeComment(text: string): string {
  return text
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_COMMENT_LENGTH);
}

/**
 * Reads a PGN including its variations and comments. chess.js only keeps the main line,
 * so it is used here just to validate and describe the single moves.
 *
 * @throws If a move is illegal or the variation brackets do not match.
 */
export function parsePgn(pgn: string): MoveTree {
  const headers: Record<string, string> = {};
  let text = pgn.replace(/^\uFEFF/, '');
  for (let match = HEADER.exec(text); match; match = HEADER.exec(text)) {
    headers[match[1]] = match[2].replace(/\\(["\\])/g, '$1');
    text = text.slice(match[0].length);
  }
  const fen = Object.entries(headers).find(([key]) => key.toLowerCase() === 'fen')?.[1];
  const tree = new MoveTree(new Chess(fen).fen(), headers);

  let node = tree.root;
  const branches: MoveNode[] = [];
  // A comment in front of the first move of a line belongs to that move.
  let lineStart = true;
  let leading = '';
  for (const [token] of text.matchAll(TOKEN)) {
    if (token.startsWith('{') && token.endsWith('}')) {
      const comment = token.slice(1, -1);
      if (lineStart) leading = `${leading} ${comment}`;
      else node.comment = normalizeComment(`${node.comment} ${comment}`);
    } else if (token === '(') {
      if (!node.parent) throw new Error('Variation without a preceding move');
      branches.push(node);
      node = node.parent;
      lineStart = true;
    } else if (token === ')') {
      const previous = branches.pop();
      if (!previous) throw new Error('Unmatched variation bracket');
      node = previous;
      lineStart = false;
      leading = '';
    } else if (!NOT_A_MOVE.test(token)) {
      const san = token.replace(/[!?]+$/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
      if (!san) continue;
      node = tree.add(node, new Chess(node.move?.after ?? tree.startFen).move(san));
      if (leading) node.comment = normalizeComment(`${leading} ${node.comment}`);
      leading = '';
      lineStart = false;
    }
  }
  if (branches.length) throw new Error('Unclosed variation');
  return tree;
}

function movetext(first: MoveNode): string {
  const { move, comment } = first;
  const number = move!.before.split(' ')[5];
  return `${move!.color === 'w' ? `${number}. ` : ''}${move!.san}${comment ? ` {${comment}}` : ''}`;
}

// A line that starts or resumes with a Black move needs its number spelled out.
function numbered(node: MoveNode): string {
  const { color, before } = node.move!;
  return `${color === 'b' ? `${before.split(' ')[5]}... ` : ''}${movetext(node)}`;
}

function writeLine(parent: MoveNode, resumed: boolean): string[] {
  const tokens: string[] = [];
  while (parent.children.length) {
    const [main, ...variations] = parent.children;
    tokens.push(resumed ? numbered(main) : movetext(main));
    for (const variation of variations) {
      tokens.push(`(${[numbered(variation), ...writeLine(variation, false)].join(' ')})`);
    }
    resumed = variations.length > 0;
    parent = main;
  }
  return tokens;
}

/** Exports the tree as PGN; the result header describes the end of the main line. */
export function writePgn(tree: MoveTree): string {
  const main = new Chess(tree.startFen);
  for (let node = tree.root.children[0]; node; node = node.children[0]) main.move(node.move!.san);

  const header = new Chess(tree.startFen);
  for (const [key, value] of Object.entries(tree.headers)) header.setHeader(key, value);
  header.setHeader('Event', 'Grimoire local game');
  const result = main.isCheckmate()
    ? main.turn() === 'w'
      ? '0-1'
      : '1-0'
    : main.isDraw()
      ? '1/2-1/2'
      : '*';
  header.setHeader('Result', result);
  const empty = header.pgn();
  if (!tree.root.children.length) return empty;
  return `${empty.slice(0, empty.lastIndexOf(']') + 1)}\n\n${writeLine(tree.root, true).join(' ')} ${result}`;
}
