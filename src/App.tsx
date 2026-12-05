import { lazy, Suspense, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AudioLines, ChevronRight, CircleHelp, Contrast, Droplets, List, MapPin, MessageCircle, Phone, Search, ShieldCheck, TriangleAlert, Volume2 } from 'lucide-react'
import { normalize, rainfall, safety, simulation, timestamp } from '../shared/monitor'
import type { District } from '../shared/contracts'
import { loadDistricts, localCatalog } from './services'
import { Assistant } from './Assistant'
import { Dialog } from './Dialog'
import { useVoice } from './voice'

const CityMap = lazy(() => import('./CityMap'))

function Status({ district }: { district: District }) {
  const Icon = district.nivel === 'normal' ? ShieldCheck : district.nivel === 'unknown' ? CircleHelp : TriangleAlert
  return <span className={`badge ${district.nivel}`}><Icon size={16} aria-hidden="true" />{district.monitoramento.rotulo}</span>
}

const districts = localCatalog.bairros
const initialDistrict = districts[0]!

export default function App() {
  const [records, setRecords] = useState(districts)
  const [selected, setSelected] = useState(initialDistrict.id)
  const [focusRequest, setFocusRequest] = useState(0)
  const [query, setQuery] = useState(initialDistrict.name)
  const [error, setError] = useState('')
  const [screen, setScreen] = useState<'list' | 'assistant' | null>(null)
  const [listFilter, setListFilter] = useState('')
  const [large, setLarge] = useState(() => localStorage.getItem('geo-fonte') === 'grande')
  const [contrast, setContrast] = useState(() => localStorage.getItem('geo-contraste') === 'alto')
  const voice = useVoice()
  const active = records.find(district => district.id === selected) ?? initialDistrict
  const details = active.monitoramento
  const spokenDistrict = `${active.name}, Salvador. Chuva ilustrativa em ${details.periodo_horas} horas: ${rainfall(details)}. Nível de atenção: ${details.rotulo}. ${details.orientacao} ${safety}`
  const filteredDistricts = records.filter(item => normalize(item.name).includes(normalize(listFilter)))
  const [catalogNotice, setCatalogNotice] = useState('')

  useEffect(() => {
    let current = true
    void loadDistricts().then(result => { if (current) setRecords(result.bairros) }).catch(() => {
      if (current) setCatalogNotice('API indisponível. Exibindo a cópia local da simulação.')
    })
    return () => { current = false }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('large', large)
    document.documentElement.classList.toggle('contrast', contrast)
    localStorage.setItem('geo-fonte', large ? 'grande' : 'normal')
    localStorage.setItem('geo-contraste', contrast ? 'alto' : 'normal')
  }, [large, contrast])

  function select(id: string) {
    const district = records.find(item => item.id === id)
    if (!district) return
    voice.stopSpeaking()
    setSelected(id)
    setQuery(district.name)
    setError('')
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const term = normalize(query)
    const exact = records.find(district => normalize(district.name) === term)
    const matches = term ? records.filter(district => normalize(district.name).includes(term)) : []
    const district = exact ?? (matches.length === 1 ? matches[0] : undefined)
    if (district) {
      select(district.id)
      setFocusRequest(request => request + 1)
      return
    }
    setError(!term ? 'Digite o nome de um bairro.' : matches.length ? 'Digite um nome mais específico.' : 'Bairro não encontrado. Escolha um bairro da lista.')
  }

  return <>
    <a className="skip" href="#conteudo">Pular para o conteúdo</a>
    <header className="site-header">
      <div className="shell header-inner">
        <div className="brand"><span className="brand-icon"><span className="brand-image"><img src="/logo-pedagua-clara.jpg" alt="" width={46} height={46} /></span></span><div><strong>Pé d’água</strong><small>Monitoramento climático · Salvador, BA</small></div></div>
        <div className="access-tools" role="group" aria-label="Acessibilidade">
          <button type="button" className="icon-button" aria-label={voice.speaking ? 'Parar leitura' : 'Ouvir resumo da página'} title={voice.speaking ? 'Parar leitura' : 'Ouvir resumo da página'} onClick={() => voice.speak(`Pé d’água. Consulte um bairro pelo campo de busca ou pela lista de bairros. ${spokenDistrict} Use Perguntar ao assistente para conversar por texto ou voz.`)}>{voice.speaking ? <AudioLines size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}</button>
          <button className="icon-button font-normal" aria-label="Fonte normal" aria-pressed={!large} onClick={() => setLarge(false)}>A</button>
          <button className="icon-button" aria-label="Aumentar fonte" aria-pressed={large} onClick={() => setLarge(true)}>A+</button>
          <button className="icon-button" aria-label="Alto contraste" aria-pressed={contrast} onClick={() => setContrast(value => !value)}><Contrast size={20} /></button>
        </div>
      </div>
    </header>
    <main id="conteudo" tabIndex={-1} className="shell main">
      <section className="search-section" aria-labelledby="search-title">
        <h1 id="search-title">Consulte seu bairro</h1>
        <p className="muted">Consulte a chuva acumulada e o nível de atenção. <span className="data-note">Dados ilustrativos</span></p>
        <form className="search-form" onSubmit={search}>
          <div className="search-input"><Search size={21} aria-hidden="true" /><label htmlFor="search" className="sr-only">Nome do bairro</label><input id="search" list="nomes-bairros" type="search" value={query} onChange={event => { setQuery(event.target.value); setError('') }} placeholder="Ex.: Bom Juá, Valéria…" autoComplete="off" aria-invalid={!!error} aria-describedby={error ? 'search-error' : undefined} /></div>
          <datalist id="nomes-bairros">{records.map(item => <option key={item.id} value={item.name} />)}</datalist>
          <button className="button primary" type="submit">Buscar bairro</button>
        </form>
        {error && <p id="search-error" className="form-error" role="alert">{error}</p>}
        <div className="quick-links" aria-label="Bairros em destaque">
          {records.slice(0, 4).map(district => <button className="chip" key={district.id} onClick={() => select(district.id)} aria-pressed={active.id === district.id}><MapPin size={15} aria-hidden="true" />{district.name}</button>)}
        </div>
      </section>
      {catalogNotice && <p role="status">{catalogNotice}</p>}
      <div className="dashboard">
        <div className="detail-column">
          <article className="panel district" aria-labelledby="district-title">
            <p className="sr-only" role="status">{active.name}. {rainfall(details)} em {details.periodo_horas} horas. {details.rotulo}. Dados ilustrativos.</p>
            <div className="district-title"><h2 id="district-title">{active.name}</h2><span className="muted">Salvador, BA</span></div>
            <div className="level-row"><span>Nível de atenção</span><Status district={active} /></div>
            <div className="rain"><div><Droplets size={19} aria-hidden="true" /> Chuva ilustrativa em {details.periodo_horas} horas</div><strong>{rainfall(details)}</strong><p>{details.resumo}</p></div>
            <dl className="metadata"><div><dt>Data do cenário</dt><dd>{timestamp(details)}</dd></div></dl>
            <div className={`guidance ${active.nivel}`}><TriangleAlert size={19} aria-hidden="true" /><p>{details.orientacao}</p></div>
          </article>
          <button className="button primary listen" onClick={() => voice.speak(spokenDistrict)}>{voice.speaking ? <AudioLines size={20} /> : <Volume2 size={20} />}{voice.speaking ? 'Parar leitura' : 'Ouvir informações deste bairro'}</button>
          {voice.message && <p role="status">{voice.message}</p>}
        </div>
        <Suspense fallback={<p className="panel map-loading" role="status">Carregando mapa…</p>}><CityMap active={active} records={records} focusRequest={focusRequest} onSelect={select} onList={() => { setListFilter(''); setScreen('list') }} /></Suspense>
      </div>
      <div className="assistant-entry">
      <button className="assistant-open button" onClick={() => { voice.stopSpeaking(); setScreen('assistant') }}><MessageCircle size={21} /> Perguntar ao assistente</button>
      </div>
      <aside className="emergency panel" aria-labelledby="emergency-title">
        <span className="emergency-icon"><Phone size={23} aria-hidden="true" /></span><div><h2 id="emergency-title">Defesa Civil · 199</h2><p className="muted">Em caso de risco real, peça ajuda. Atendimento 24 horas.</p></div><a className="button outline" href="tel:199"><Phone size={17} /> Ligar para 199</a>
      </aside>
      <footer>{simulation}</footer>
    </main>
    {screen === 'assistant' && <Assistant district={active} close={() => setScreen(null)} />}
    {screen === 'list' && <Dialog title="Bairros em texto" close={() => setScreen(null)}>
      <p className="dialog-note"><List size={18} aria-hidden="true" /> Chuva em 72 horas e níveis de atenção · Dados ilustrativos</p>
      <div className="district-filter">
        <label htmlFor="district-filter">Filtrar bairros</label>
        <input id="district-filter" type="search" value={listFilter} onChange={event => setListFilter(event.target.value)} />
        <p role="status">{filteredDistricts.length} de {records.length} bairros</p>
      </div>
      <ul className="district-list">
        {filteredDistricts.map(district => <li key={district.id}><button onClick={() => { select(district.id); setScreen(null) }} aria-current={active.id === district.id ? 'true' : undefined}>
          <span><strong>{district.name}</strong><span className="muted">{rainfall(district.monitoramento)}</span></span><Status district={district} /><ChevronRight size={17} aria-hidden="true" />
        </button></li>)}
      </ul>
    </Dialog>}
  </>
}
