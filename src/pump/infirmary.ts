import still from '../../art/station/infirmary.png'
import { points, training, learn, type Profile, type Talent } from './expedition'

const art = URL.createObjectURL(new Blob([new Uint8Array(still)], { type: 'image/png' }))
const talents = Object.keys(training) as Talent[]
const etching: Record<Talent, string> = {
  vitality:
    '<path d="M24 6v26m-4-24 4 3 4-3M9 14q6 1 11-3m19 3q-6 1-11-3M20 14Q4 16 10 28q2-8 10-9m8-5q16 2 10 14-2-8-10-9M20 23q-12 4-7 11 1-5 7-6m8-5q12 4 7 11-1-5-7-6M20 32q-5 4-2 7l2-3m8-4q5 4 2 7l-2-3M24 36v6"/>',
  focus:
    '<path d="M4 24q20-25 40 0-20 25-40 0zM8 17q16-16 32 0M9 31q15 16 30 0M24 3v5m0 32v5M13 8l2 3M35 8l-2 3"/><circle cx="24" cy="24" r="9"/><path d="M24 17q6 7 0 14-6-7 0-14" fill="currentColor"/>',
  sync: '<path d="M26 6C0 12 7 35 20 28c11-7 10-13 7-16-4-5-11 2-5 5M22 42c26-6 19-29 6-22-11 7-10 13-7 16 4 5 11-2 5-5M15 12C2 18 3 34 14 36M33 36C46 30 45 14 34 12M12 38l4 3M36 10l-4-3"/>'
}
const glint: Record<Talent, string> = {
  vitality:
    'M119 407Q181 274 272 247Q309 232 352 259 M193 358Q242 292 299 289Q337 273 369 308 M264 420Q305 368 354 351L382 328 M323 457Q328 403 387 379 M356 433L383 396',
  focus: 'M524 271Q534 218 604 167Q653 136 702 147 M728 204Q726 259 664 314Q638 338 584 349 M629 317L662 292',
  sync: 'M677 636Q700 628 722 603L738 593L747 560L769 534Q770 499 819 488 M732 646Q777 624 797 616L838 591Q875 565 856 543L824 532 M787 653Q818 646 830 627Q875 616 896 584L906 553L897 521 M849 633Q903 609 919 563Q932 512 889 478 M738 592L758 577L778 547'
}
export function rest(
  dialog: HTMLElement,
  profile: Profile,
  gained: number,
  canSave: () => boolean,
  save: () => void
) {
  dialog.innerHTML = `<section class="infirmary" aria-label="总部休整">
  <div class="recovery"><img alt="" src="${art}"><svg aria-hidden="true" viewBox="0 0 1672 941" preserveAspectRatio="none">${talents.map((t) => `<path data-nerve="${t}" d="${glint[t]}"/>`).join('')}</svg></div>
  <div class="breath"></div>
  <div class="medNote"><div><svg viewBox="0 0 122 28" aria-hidden="true"><path d="M1 15h19l5-4 5 4h11l5-13 6 24 5-11h11q9-12 17 0h36"/>${profile.wins ? '<path d="M1 17h38l6-3 4 3h16l4-12 5 21 4-9h12q6-8 12 0h19"/>' : ''}</svg>七号　/　${profile.wins ? '双重心搏' : '生命体征稳定'}</div>
  <p>${profile.wins ? '我屏住了呼吸。另一颗心脏还在跳。' : gained ? '伤口已经愈合。它比我恢复得更快。' : '这只手，刚才是自己动的。'}</p>
  </div>
  <div class="medMenu">
  <div class="medStation"><i></i>深海救援局　 /　 医疗舱 07</div>
  <h2>总部休整</h2>
  <div class="medStats">熟练度　<b>${profile.xp}</b>${gained ? `<em>本次 +${gained}</em>` : ''}<span>天赋点　<b id="unspent"></b></span></div>
  <div class="choices">${talents
    .map(
      (t) => `<button data-learn="${t}"><svg viewBox="0 0 48 48" aria-hidden="true">${etching[t]}</svg>
  <span class="technique"><strong>${training[t][0]}</strong><small>${training[t][1]}</small></span>
  <span class="rank"></span><span class="cross" aria-hidden="true">＋</span></button>`
    )
    .join('')}</div>
  <div class="medCost" role="status"></div>
  <button id="depart" class="command">${profile.wins || gained || profile.xp ? '再次出发' : '前往泵站'}<svg viewBox="0 0 48 24" aria-hidden="true"><path d="M1 12h40M32 3l10 9-10 9M22 7l5 5-5 5"/></svg></button>
  </div>
  <button id="homeBase"><kbd>Esc</kbd> 返回标题</button>
  <small class="unsaved" hidden>存储不可用，训练仅在本次打开时有效</small>
  </section>`
  const root = dialog.querySelector<HTMLElement>('.infirmary')!
  const options = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-learn]'))
  const status = root.querySelector<HTMLElement>('.medCost')!
  const illuminate = (t?: string) => {
    for (const path of root.querySelectorAll<SVGPathElement>('[data-nerve]'))
      path.classList.toggle('lit', path.dataset.nerve === t)
  }
  function update(raised?: Talent) {
    const available = points(profile)
    root.querySelector('.unsaved')!.toggleAttribute('hidden', canSave())
    root.querySelector('#unspent')!.textContent = String(available)
    const full = talents.every((t) => profile.levels[t] === 3)
    const hint = full
      ? '所有天赋已升满'
      : available
        ? '选择天赋永久强化　·　消耗 1 点'
        : `再获得 ${4 - (profile.xp % 4)} 点熟练度可提升天赋`
    status.textContent = raised
      ? `${training[raised][0]} 已提升　·　${full ? '全部升满' : available ? '剩余 ' + available + ' 点天赋' : hint}`
      : hint
    for (const b of options) {
      const t = b.dataset.learn as Talent,
        n = profile.levels[t]
      b.setAttribute('aria-disabled', String(!available || n >= 3))
      b.querySelector('.rank')!.innerHTML =
        `<span>${n} / 3</span><i>${[1, 2, 3].map((i) => `<u class="${n >= i ? 'set' : ''}"></u>`).join('')}</i>`
      b.querySelector('.cross')!.textContent = n === 3 ? '✓' : available ? '＋' : ''
    }
  }
  update()
  for (const b of options) {
    const t = b.dataset.learn as Talent
    b.onpointerenter = b.onfocus = () => illuminate(t)
    b.onpointerleave = b.onblur = () => illuminate()
    b.onclick = () => {
      if (!learn(profile, t)) return
      save()
      update(t)
      illuminate(t)
      b.animate([{ filter: 'brightness(2.3)' }, { filter: 'brightness(1)' }], { duration: 580 })
    }
  }
}
