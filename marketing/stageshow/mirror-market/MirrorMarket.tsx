import { RotateCw } from 'lucide-react'
import { Bar, Button, Card, Stage, Text, Window, type Act } from '../../kit'
import { FluidOrb } from './orb'
import './mirror.css'

type Phase = 'idle' | 'loading' | 'resolving' | 'handoff' | 'resetting'
type S = { phase: Phase }

const BRAND = 'MIRROR MARKET'
const LISTING = 'LISTING 4471'
const ANALYZE = 'ANALYZE'
const LOADING = 'CHECKING SOURCES'
const CLEARED = 'NO KNOWN FLAGS'
const CLAIM = 'SAME PHOTO, 2 OTHER LISTINGS'
const DIGEST = 'sha256: 6f2a…9c41'
const ASK_HEAD = 'WHAT TO ASK'
const ASK_CTA = 'ASK THE SELLER'
const STAMP = 'NOT A VERDICT'

const FINDINGS = [
  { claim: CLAIM, w: [124, 92], h: [9, 7] },
  { claim: null, w: [148, 74], h: [9, 7] },
  { claim: null, w: [112, 88], h: [9, 7] },
]
const TRACE = [54, 42, 62]

const REST = { wide: { x: 742, y: 330 }, compact: { x: 246, y: 322 } }
const POSTER: S = { phase: 'handoff' }

async function script(a: Act<S>) {
  await a.wait(900)
  a.mark('analyze')
  await a.move({ at: 'analyze', x: 0.84, y: 0.6 })
  await a.wait(240)
  await a.click('analyze')
  a.put({ phase: 'loading' })
  await a.wait(5000)
  a.mark('resolve')
  a.put({ phase: 'resolving' })
  await a.wait(1500)
  a.mark('handoff')
  a.put({ phase: 'handoff' })
  await a.wait(2200)
  a.mark('reset')
  await a.move('reset')
  await a.wait(160)
  await a.click('reset')
  a.put({ phase: 'resetting' })
  await a.wait(900)
  await a.move('rest')
  await a.wait(480)
  await a.snap({ phase: 'idle' })
}

export default function MirrorMarket() {
  return (
    <Stage<S>
      width={1000}
      height={420}
      compact={{ below: 560, width: 358, height: 400 }}
      initial={{ phase: 'idle' }}
      poster={POSTER}
      script={script}
      theme="dark"
      fidelity="realistic"
      cursor={{ at: REST }}
      tokens={{
        '--ss-radius-sm': '2px',
        '--ss-radius-md': '2px',
        '--ss-radius-lg': '2px',
        '--ss-radius-window': '2px',
        '--ss-radius-pill': '999px',
        '--ss-control': '30px',
        '--ss-row': '22px',
      }}
      className="mm"
    >
      {(s, rect, layout) => {
        const ready = s.phase === 'resolving' || s.phase === 'handoff'
        const resetting = s.phase === 'resetting'
        const loading = s.phase === 'loading'
        const shown = true
        const straddle = rect('straddle')
        const satLeft = layout === 'compact' ? 24 : (straddle.x > 0 ? straddle.x - 88 : 804)
        const satTop = layout === 'compact' ? 338 : 150

        const board = (
              <div className="mm-body">
                <div className="mm-top">
                  <Text className="mm-brand">{BRAND}</Text>
                  <span className="mm-case">CASE 4471</span>
                  <span
                    className="mm-reset"
                    data-target="reset"
                    data-cursor="hand"
                    role="button"
                    aria-label="New case"
                  >
                    <RotateCw size={14} strokeWidth={2} />
                  </span>
                </div>
                <div className="mm-rule" />

                <div className="mm-main">
                  <div className="mm-lead">
                    <Card pad="small" gap={0} className="mm-intake">
                      <div className="mm-intake-row">
                        <Text className="mm-listing">{LISTING}</Text>
                        <Button
                          variant="primary"
                          size="large"
                          data-target="analyze"
                          data-cursor="hand"
                          className="mm-analyze"
                        >
                          {ANALYZE}
                        </Button>
                      </div>
                      <div className="mm-intake-sub">
                        <Bar w={layout === 'compact' ? 168 : 268} h={7} tone={2} />
                      </div>
                    </Card>

                    <div className="mm-status" data-target="status" data-loading={loading || undefined}>
                      <span className="mm-status-slot">
                        <span className="mm-status-idle"><Bar w={layout === 'compact' ? 120 : 178} h={8} tone={2} /></span>
                        <span className="mm-status-busy">
                          <FluidOrb size={layout === 'compact' ? 40 : 48} />
                          <Text className="mm-status-word">{LOADING}</Text>
                        </span>
                      </span>
                    </div>

                    <Card pad="small" gap={0} className="mm-scope" data-ready={ready || undefined} data-reset={resetting || undefined}>
                      <div className="mm-scope-head">
                        <Text className="mm-cleared">{CLEARED}</Text>
                        <span className="mm-stamp">{STAMP}</span>
                      </div>
                      <div className="mm-scope-sub">
                        <Bar w={layout === 'compact' ? 126 : 232} h={6} tone={2} />
                        <Bar w={layout === 'compact' ? 88 : 156} h={6} tone={2} />
                      </div>
                    </Card>

                    <div className="mm-ledger-label"><Bar w={layout === 'compact' ? 92 : 128} h={7} tone={2} /></div>
                    <div className="mm-findings" data-reset={resetting || undefined}>
                      {FINDINGS.map((f, i) => (
                        <Card
                          key={i}
                          pad="small"
                          gap={0}
                          className="mm-find"
                          data-ready={ready || undefined}
                          data-reset={resetting || undefined}
                          style={{ ['--i' as string]: i }}
                        >
                          <div className="mm-find-head">
                            <span className="mm-find-mark" />
                            <span className="mm-find-slot">
                              <Bar w={f.w[0]!} h={f.h[0]!} tone={2} className="mm-sk" />
                              {f.claim
                                ? <Text className="mm-find-claim mm-real">{f.claim}</Text>
                                : <Bar w={f.w[0]!} h={f.h[0]!} tone={4} className="mm-real mm-realbar" />}
                            </span>
                          </div>
                          <div className="mm-find-digest">
                            <Bar w={f.w[1]!} h={f.h[1]!} tone={2} className="mm-sk" />
                            {i === 0
                              ? <Text className="mm-digest mm-real">{DIGEST}</Text>
                              : <Bar w={f.w[1]!} h={f.h[1]!} tone={3} className="mm-real mm-realbar" />}
                          </div>
                        </Card>
                      ))}
                    </div>
                  </div>

                  <div className="mm-rail">
                    <div className="mm-rail-label"><Bar w={72} h={7} tone={2} /></div>
                    <div className="mm-trace" data-ready={ready || undefined} data-reset={resetting || undefined}>
                      {TRACE.map((w, i) => (
                        <div key={i} className="mm-trace-row" style={{ ['--i' as string]: i }}>
                          <span className="mm-trace-dot"><Bar w={8} h={8} r={2} tone={2} className="mm-sk" /><span className="mm-trace-ok mm-real" /></span>
                          <Bar w={w} h={7} tone={2} className="mm-sk" />
                        </div>
                      ))}
                    </div>
                    <div className="mm-memo"><Bar w={128} h={7} tone={2} /><Bar w={96} h={7} tone={2} /><Bar w={140} h={7} tone={2} /></div>
                  </div>
                </div>

                <span data-target="straddle" className="mm-straddle" />
              </div>
        )

        return (
          <>
            {layout === 'compact'
              ? <div className="mm-compact-board" data-phase={s.phase}>{board}</div>
              : <Window url="mirror.market/case/4471" className="mm-win" data-phase={s.phase}>{board}</Window>}

            <Card pad="small" gap={0} className="mm-satellite" data-show={shown || undefined} data-active={s.phase === 'handoff' || undefined} style={{ left: satLeft, top: satTop }}>
              <div className="mm-sat-top">
                <Text className="mm-sat-head">{ASK_HEAD}</Text>
              </div>
              <div className="mm-sat-q"><Bar w={112} h={8} tone={2} /><Bar w={132} h={8} tone={2} /></div>
              <div className="mm-sat-q mm-sat-q--dashed"><Bar w={92} h={8} tone={2} /></div>
              <div className="mm-sat-foot"><Text className="mm-sat-cta">{ASK_CTA}</Text></div>
            </Card>

            <span data-target="rest" style={{ position: 'absolute', left: REST[layout].x, top: REST[layout].y }} />
          </>
        )
      }}
    </Stage>
  )
}











