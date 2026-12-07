#!/usr/bin/env node
// Agregador dos gates do Balcão. Roda TODAS as verificações (não para na primeira
// falha), traduz a saída de cada ferramenta e termina com a lista de violações,
// uma por linha: "<ID> <arquivo>" (dependência sem uso: "<ID> <package.json> <nome>").
// Sai com 1 se houver qualquer violação ou se alguma ferramenta quebrar.
//
// Uso: node scripts/gates.mjs [--so-tipos-e-lint]
//   --so-tipos-e-lint  roda só G1, G2/G5/R1/R2 (ESLint) e a varredura de diretivas.
//
// Ferramenta de cada gate: docs em README.md#gates.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RAPIDO = process.argv.includes('--so-tipos-e-lint')
const PACOTES = ['api', 'web']
const DIRETIVAS = /eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck/

const violacoes = []
const detalhes = []
const quebras = []

function registra(id, arquivo, extra = '', detalhe = '') {
  violacoes.push([id, arquivo, extra].filter(Boolean).join(' '))
  if (detalhe) detalhes.push(`  ${id} ${arquivo}${extra ? ` ${extra}` : ''}: ${detalhe}`)
}

function rel(pacote, arquivo) {
  const abs = path.isAbsolute(arquivo) ? arquivo : path.join(ROOT, pacote, arquivo)
  return path.relative(ROOT, abs).split(path.sep).join('/')
}

function roda(pacote, bin, args) {
  return new Promise((resolve) => {
    const exe = path.join(ROOT, pacote, 'node_modules', '.bin', bin)
    if (!existsSync(exe)) {
      resolve({ code: 127, out: '', err: `${pacote}/node_modules/.bin/${bin} não existe (rode ./scripts/up.sh ou npm ci em ${pacote}/)` })
      return
    }
    const p = spawn(exe, args, { cwd: path.join(ROOT, pacote), env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } })
    let out = ''
    let err = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (err += d))
    p.on('close', (code) => resolve({ code: code ?? 1, out, err }))
    p.on('error', (e) => resolve({ code: 127, out, err: String(e) }))
  })
}

function quebrou(nome, r) {
  quebras.push(`${nome}: a ferramenta falhou sem relatório utilizável (código ${r.code})\n${(r.err || r.out).trim().split('\n').slice(-15).join('\n')}`)
}

// G1: tsc --noEmit
async function g1(pacote) {
  const r = await roda(pacote, 'tsc', ['--noEmit', '-p', 'tsconfig.json', '--pretty', 'false'])
  let achou = false
  for (const linha of r.out.split('\n')) {
    const m = linha.match(/^(.+?)\(\d+,\d+\): error (TS\d+: .*)$/)
    if (m) {
      achou = true
      registra('G1', rel(pacote, m[1]), '', m[2])
    } else if (/^error TS\d+/.test(linha)) {
      achou = true
      registra('G1', `${pacote}/tsconfig.json`, '', linha)
    }
  }
  if (r.code !== 0 && !achou) quebrou(`G1 ${pacote}`, r)
}

// G2 (+ G5, R1, R2 que vivem no ESLint com a mensagem "[ID] ...")
async function lint(pacote) {
  const r = await roda(pacote, 'eslint', ['.', '-f', 'json'])
  let dados
  try {
    dados = JSON.parse(r.out)
  } catch {
    quebrou(`G2 ${pacote}`, r)
    return
  }
  for (const arq of dados) {
    for (const msg of arq.messages) {
      const m = msg.message.match(/^\[([A-Z]\d+)\]\s*(.*)$/)
      const id = m ? m[1] : 'G2'
      registra(id, rel(pacote, arq.filePath), '', `${msg.line}:${msg.column} ${m ? m[2] : msg.message} (${msg.ruleId ?? 'eslint'})`)
    }
  }
}

// Diretivas de supressão são proibidas em api/src e web/src (contam como G2).
async function diretivas(pacote) {
  const r = await new Promise((resolve) => {
    const p = spawn('git', ['grep', '-n', '-I', '--untracked', '-E', DIRETIVAS.source, '--', `${pacote}/src`], { cwd: ROOT })
    let out = ''
    p.stdout.on('data', (d) => (out += d))
    p.on('close', () => resolve(out))
    p.on('error', () => resolve(''))
  })
  for (const linha of r.split('\n').filter(Boolean)) {
    const [arquivo, num] = linha.split(':')
    registra('G2', arquivo, '', `${num}: diretiva de supressão proibida`)
  }
}

// G3: testes unitários da API (api/src/**/*.test.ts)
async function g3() {
  const dir = mkdtempSync(path.join(tmpdir(), 'balcao-gates-'))
  const saida = path.join(dir, 'vitest.json')
  const r = await roda('api', 'vitest', ['run', '--reporter=json', `--outputFile=${saida}`])
  let dados
  try {
    dados = JSON.parse(readFileSync(saida, 'utf8'))
  } catch {
    dados = null
  }
  rmSync(dir, { recursive: true, force: true })
  if (!dados) {
    if (r.code !== 0) quebrou('G3 api', r)
    return
  }
  for (const arq of dados.testResults) {
    if (arq.status === 'passed') continue
    const falhas = arq.assertionResults.filter((t) => t.status === 'failed').map((t) => t.fullName)
    registra('G3', rel('api', arq.name), '', falhas.length ? falhas.join('; ') : (arq.message || 'arquivo de teste falhou').split('\n')[0])
  }
  if (r.code !== 0 && dados.testResults.every((a) => a.status === 'passed')) quebrou('G3 api', r)
}

// G4, G6, G7, G8, G9: dependency-cruiser (o nome da regra é o ID)
async function camadas(pacote) {
  const r = await roda(pacote, 'depcruise', ['src', '--output-type', 'json'])
  let dados
  try {
    dados = JSON.parse(r.out)
  } catch {
    quebrou(`camadas ${pacote}`, r)
    return
  }
  for (const v of dados.summary.violations) {
    const destino = v.cycle ? v.cycle.map((c) => (typeof c === 'string' ? c : c.name)).join(' -> ') : v.to
    registra(v.rule.name, rel(pacote, v.from), '', `importa ${destino}`)
  }
}

// G10: knip (arquivos, exports, tipos e dependências sem uso)
async function g10(pacote) {
  const r = await roda(pacote, 'knip', ['--no-progress', '--reporter', 'json', '--no-config-hints'])
  let dados
  try {
    dados = JSON.parse(r.out)
  } catch {
    quebrou(`G10 ${pacote}`, r)
    return
  }
  for (const f of dados.files ?? []) registra('G10', rel(pacote, f), '', 'arquivo sem uso')
  for (const issue of dados.issues ?? []) {
    const arquivo = rel(pacote, issue.file)
    for (const f of issue.files ?? []) registra('G10', rel(pacote, f.name ?? issue.file), '', 'arquivo sem uso')
    for (const tipo of ['dependencies', 'devDependencies', 'optionalPeerDependencies', 'unlisted', 'binaries', 'unresolved']) {
      for (const d of issue[tipo] ?? []) registra('G10', arquivo, d.name, tipo)
    }
    for (const tipo of ['exports', 'types', 'nsExports', 'nsTypes', 'enumMembers', 'namespaceMembers', 'classMembers', 'duplicates']) {
      for (const e of issue[tipo] ?? []) {
        const nome = Array.isArray(e) ? e.map((x) => x.name).join('|') : e.name
        registra('G10', arquivo, '', `${tipo} sem uso: ${nome}`)
      }
    }
  }
}

const tarefas = []
for (const p of PACOTES) tarefas.push(g1(p), lint(p), diretivas(p))
if (!RAPIDO) {
  tarefas.push(g3())
  for (const p of PACOTES) tarefas.push(camadas(p), g10(p))
}
await Promise.all(tarefas)

const unicas = [...new Set(violacoes)].sort()
if (detalhes.length) {
  console.log('Detalhes:')
  for (const d of [...new Set(detalhes)].sort()) console.log(d)
  console.log('')
}
for (const q of quebras) console.log(`ERRO DE FERRAMENTA ${q}\n`)

if (unicas.length === 0 && quebras.length === 0) {
  console.log(`Gates ok (${RAPIDO ? 'G1, G2, G5, R1, R2' : 'G1–G10, R1, R2'}): nenhuma violação.`)
  process.exit(0)
}
console.log(`Violações (${unicas.length}):`)
for (const v of unicas) console.log(v)
process.exit(1)
