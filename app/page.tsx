'use client'

import { useState, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { getSchedule, getScheduleLogs, pauseSchedule, resumeSchedule, cronToHuman } from '@/lib/scheduler'
import type { Schedule, ExecutionLog } from '@/lib/scheduler'
import { FiTrendingUp, FiTrendingDown, FiMail, FiSettings, FiClock, FiRefreshCw, FiCheck, FiX, FiAlertTriangle, FiChevronDown, FiChevronUp, FiPlay, FiPause, FiActivity, FiDollarSign, FiBarChart2, FiCalendar, FiSend } from 'react-icons/fi'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const AGENT_ID = '6992c268e9c656b13d173d93'
const SCHEDULE_ID = '6992c26e399dfadeac3770f7'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface ReportData {
  workflow_status?: string
  research_summary?: string
  current_price?: string
  daily_change?: string
  daily_change_percent?: string
  rsi_14?: string
  macd?: string
  sma_50?: string
  sma_200?: string
  bollinger_upper?: string
  bollinger_lower?: string
  market_sentiment?: string
  recent_news?: string
  support_level?: string
  resistance_level?: string
  email_status?: string
  email_recipient?: string
  delivery_timestamp?: string
  error_message?: string
  timestamp?: string
}

// ---------------------------------------------------------------------------
// Sample data for demonstration
// ---------------------------------------------------------------------------
const SAMPLE_REPORT: ReportData = {
  workflow_status: 'Completed',
  research_summary: '## Tesla (TSLA) Daily Analysis\n\nTesla shares rose modestly in today\'s session, supported by strong delivery numbers and positive analyst revisions.\n\n### Key Highlights\n- **Deliveries:** Q4 deliveries exceeded consensus estimates by 3.2%\n- **Production:** Shanghai Gigafactory running at record output\n- **Analyst Consensus:** 18 Buy, 12 Hold, 5 Sell\n\n### Technical Outlook\nThe stock is trading above its 50-day SMA, indicating short-term bullish momentum. RSI at 58.3 suggests the stock is neither overbought nor oversold. The MACD crossover from two sessions ago remains intact, providing a mild bullish signal.\n\n### Risk Factors\n- Increasing competition in the EV space from BYD and legacy automakers\n- Regulatory uncertainty around autonomous driving features\n- Macro headwinds from higher interest rates impacting auto financing',
  current_price: '$248.42',
  daily_change: '+$3.17',
  daily_change_percent: '+1.29%',
  rsi_14: '58.3',
  macd: '2.41 (Bullish)',
  sma_50: '$241.85',
  sma_200: '$227.12',
  bollinger_upper: '$262.10',
  bollinger_lower: '$221.60',
  market_sentiment: 'Moderately Bullish',
  recent_news: '- Tesla Q4 deliveries beat expectations at 484,507 vehicles\n- Elon Musk announces new Gigafactory site in Southeast Asia\n- Morgan Stanley raises TSLA target to $310 from $280\n- NHTSA opens review of Full Self-Driving beta v12.5\n- Tesla Energy division reports 150% YoY growth in Megapack deployments',
  support_level: '$235.50',
  resistance_level: '$258.75',
  email_status: 'Sent',
  email_recipient: 'analyst@example.com',
  delivery_timestamp: '2026-02-16T13:00:05Z',
  error_message: '',
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1 font-serif">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1 font-serif">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2 font-serif">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function isPositiveChange(val?: string): boolean {
  if (!val) return false
  return val.startsWith('+') || (!val.startsWith('-') && parseFloat(val.replace(/[^0-9.-]/g, '')) > 0)
}

function formatTimestamp(ts?: string | null): string {
  if (!ts) return 'N/A'
  try {
    const d = new Date(ts)
    if (isNaN(d.getTime())) return ts
    return d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return ts
  }
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function MetricCard({ label, value, icon }: { label: string; value?: string; icon?: React.ReactNode }) {
  return (
    <div className="bg-card rounded-lg border border-border/30 p-4 shadow-sm hover:shadow-md transition-shadow duration-200">
      <div className="flex items-center gap-2 mb-1">
        {icon && <span className="text-muted-foreground">{icon}</span>}
        <span className="text-xs font-sans uppercase tracking-wider text-muted-foreground">{label}</span>
      </div>
      <p className="text-lg font-semibold font-serif text-foreground">{value ?? '--'}</p>
    </div>
  )
}

function StatusBadge({ status }: { status?: string }) {
  if (!status) return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-sans bg-muted text-muted-foreground">Unknown</span>
  const lower = status.toLowerCase()
  if (lower === 'sent' || lower === 'completed' || lower === 'success' || lower === 'active')
    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-sans bg-green-100 text-green-800"><FiCheck className="w-3 h-3" />{status}</span>
  if (lower === 'failed' || lower === 'error')
    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-sans bg-red-100 text-red-800"><FiX className="w-3 h-3" />{status}</span>
  if (lower === 'pending' || lower === 'processing' || lower === 'running')
    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-sans bg-amber-100 text-amber-800"><FiClock className="w-3 h-3" />{status}</span>
  return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-sans bg-muted text-muted-foreground">{status}</span>
}

function SentimentIndicator({ sentiment }: { sentiment?: string }) {
  if (!sentiment) return <span className="text-muted-foreground text-sm">--</span>
  const lower = sentiment.toLowerCase()
  let color = 'text-muted-foreground'
  let bgColor = 'bg-muted'
  let Icon = FiActivity
  if (lower.includes('bullish') || lower.includes('positive')) {
    color = 'text-green-800'
    bgColor = 'bg-green-100'
    Icon = FiTrendingUp
  } else if (lower.includes('bearish') || lower.includes('negative')) {
    color = 'text-red-800'
    bgColor = 'bg-red-100'
    Icon = FiTrendingDown
  } else if (lower.includes('neutral')) {
    color = 'text-amber-800'
    bgColor = 'bg-amber-100'
    Icon = FiActivity
  }
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-sans font-medium ${bgColor} ${color}`}>
      <Icon className="w-4 h-4" />
      {sentiment}
    </span>
  )
}

function SettingsModal({
  open,
  onClose,
  emailAddress,
  onEmailChange,
  onSaveEmail,
  emailSaved,
  schedule,
  scheduleLoading,
  onToggleSchedule,
}: {
  open: boolean
  onClose: () => void
  emailAddress: string
  onEmailChange: (v: string) => void
  onSaveEmail: () => void
  emailSaved: boolean
  schedule: Schedule | null
  scheduleLoading: boolean
  onToggleSchedule: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-card rounded-xl shadow-2xl border border-border/40 w-full max-w-md mx-4 p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-serif font-bold text-foreground">Settings</h2>
          <button onClick={onClose} className="p-1 rounded-md hover:bg-muted transition-colors">
            <FiX className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-6">
          {/* Email Configuration */}
          <div>
            <label className="block text-sm font-sans font-medium text-foreground mb-2">
              <FiMail className="inline w-4 h-4 mr-1" /> Email Recipient
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={emailAddress}
                onChange={(e) => onEmailChange(e.target.value)}
                placeholder="your@email.com"
                className="flex-1 px-3 py-2 rounded-lg border border-border/50 bg-background text-foreground text-sm font-sans focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <button
                onClick={onSaveEmail}
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-sans font-medium hover:opacity-90 transition-opacity"
              >
                Save
              </button>
            </div>
            {emailSaved && (
              <p className="mt-1.5 text-xs text-green-700 font-sans flex items-center gap-1">
                <FiCheck className="w-3 h-3" /> Email saved successfully
              </p>
            )}
          </div>

          {/* Schedule Info */}
          <div>
            <label className="block text-sm font-sans font-medium text-foreground mb-2">
              <FiCalendar className="inline w-4 h-4 mr-1" /> Schedule
            </label>
            <div className="bg-muted/50 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-sans text-muted-foreground">Frequency</span>
                <span className="text-sm font-sans font-medium">
                  {schedule?.cron_expression ? cronToHuman(schedule.cron_expression) : 'Daily at 13:00'} IST
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-sans text-muted-foreground">Status</span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={schedule?.is_active ? 'Active' : 'Paused'} />
                  <button
                    onClick={onToggleSchedule}
                    disabled={scheduleLoading}
                    className="p-1.5 rounded-md hover:bg-background transition-colors disabled:opacity-50"
                    title={schedule?.is_active ? 'Pause schedule' : 'Resume schedule'}
                  >
                    {schedule?.is_active ? <FiPause className="w-4 h-4" /> : <FiPlay className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              {schedule?.next_run_time && (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-sans text-muted-foreground">Next Run</span>
                  <span className="text-sm font-sans">{formatTimestamp(schedule.next_run_time)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function ReportHistoryItem({
  report,
  index,
  expanded,
  onToggle,
}: {
  report: ReportData
  index: number
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <div className="border border-border/30 rounded-lg overflow-hidden bg-card">
      <button onClick={onToggle} className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors text-left">
        <div className="flex items-center gap-3">
          <FiCalendar className="w-4 h-4 text-muted-foreground" />
          <span className="text-sm font-sans font-medium">{formatTimestamp(report?.timestamp)}</span>
          <StatusBadge status={report?.email_status} />
        </div>
        <div className="flex items-center gap-2">
          {report?.current_price && <span className="text-sm font-serif font-semibold">{report.current_price}</span>}
          {expanded ? <FiChevronUp className="w-4 h-4" /> : <FiChevronDown className="w-4 h-4" />}
        </div>
      </button>
      {expanded && (
        <div className="px-4 pb-4 border-t border-border/20">
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="text-center p-2 bg-muted/30 rounded-md">
              <span className="text-xs font-sans text-muted-foreground block">Price</span>
              <span className="text-sm font-serif font-semibold">{report?.current_price ?? '--'}</span>
            </div>
            <div className="text-center p-2 bg-muted/30 rounded-md">
              <span className="text-xs font-sans text-muted-foreground block">Change</span>
              <span className={`text-sm font-serif font-semibold ${isPositiveChange(report?.daily_change) ? 'text-green-700' : 'text-red-700'}`}>
                {report?.daily_change ?? '--'} ({report?.daily_change_percent ?? '--'})
              </span>
            </div>
            <div className="text-center p-2 bg-muted/30 rounded-md">
              <span className="text-xs font-sans text-muted-foreground block">RSI</span>
              <span className="text-sm font-serif font-semibold">{report?.rsi_14 ?? '--'}</span>
            </div>
            <div className="text-center p-2 bg-muted/30 rounded-md">
              <span className="text-xs font-sans text-muted-foreground block">Sentiment</span>
              <span className="text-sm font-serif font-semibold">{report?.market_sentiment ?? '--'}</span>
            </div>
          </div>
          {report?.research_summary && (
            <div className="mt-3">
              {renderMarkdown(report.research_summary)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------
export default function Page() {
  // State
  const [loading, setLoading] = useState(false)
  const [reportData, setReportData] = useState<ReportData | null>(null)
  const [emailAddress, setEmailAddress] = useState('')
  const [emailSaved, setEmailSaved] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [executionLogs, setExecutionLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [reportHistory, setReportHistory] = useState<ReportData[]>([])
  const [expandedReport, setExpandedReport] = useState<number | null>(null)
  const [showSample, setShowSample] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [logsOpen, setLogsOpen] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Mount-time inits
  useEffect(() => {
    const saved = localStorage.getItem('tsla_email')
    if (saved) setEmailAddress(saved)

    try {
      const history = JSON.parse(localStorage.getItem('tsla_reports') || '[]')
      if (Array.isArray(history)) {
        setReportHistory(history)
        if (history.length > 0) setReportData(history[0])
      }
    } catch { /* ignore */ }

    fetchScheduleInfo()
    fetchLogs()
  }, [])

  const fetchScheduleInfo = useCallback(async () => {
    setScheduleLoading(true)
    try {
      const res = await getSchedule(SCHEDULE_ID)
      if (res.success && res.schedule) {
        setSchedule(res.schedule)
      }
    } catch { /* ignore */ }
    setScheduleLoading(false)
  }, [])

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true)
    try {
      const res = await getScheduleLogs(SCHEDULE_ID, { limit: 10 })
      if (res.success) {
        setExecutionLogs(Array.isArray(res.executions) ? res.executions : [])
      }
    } catch { /* ignore */ }
    setLogsLoading(false)
  }, [])

  // Analysis handler
  const handleRunAnalysis = useCallback(async () => {
    setLoading(true)
    setError(null)
    setStatusMsg(null)
    setActiveAgentId(AGENT_ID)
    try {
      const message = emailAddress
        ? `Run the daily Tesla (TSLA) stock analysis workflow. Research current stock data, technical indicators, and market sentiment, then compile and send the analysis report via email. Send the report to: ${emailAddress}`
        : `Run the daily Tesla (TSLA) stock analysis workflow. Research current stock data, technical indicators, and market sentiment.`

      const result = await callAIAgent(message, AGENT_ID)

      if (result.success && result?.response?.result) {
        const data = result.response.result as ReportData
        const tsNow = new Date().toISOString()
        const withTs = { ...data, timestamp: tsNow }
        setReportData(withTs)
        setStatusMsg('Analysis complete')

        try {
          const history = JSON.parse(localStorage.getItem('tsla_reports') || '[]')
          const arr = Array.isArray(history) ? history : []
          const updated = [withTs, ...arr].slice(0, 7)
          localStorage.setItem('tsla_reports', JSON.stringify(updated))
          setReportHistory(updated)
        } catch { /* ignore */ }
      } else {
        setError(result?.error ?? result?.response?.message ?? 'Analysis failed. Please try again.')
      }
    } catch (err) {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [emailAddress])

  // Toggle schedule
  const handleToggleSchedule = useCallback(async () => {
    if (!schedule) return
    setScheduleLoading(true)
    try {
      if (schedule.is_active) {
        await pauseSchedule(SCHEDULE_ID)
      } else {
        await resumeSchedule(SCHEDULE_ID)
      }
      await fetchScheduleInfo()
    } catch { /* ignore */ }
    setScheduleLoading(false)
  }, [schedule, fetchScheduleInfo])

  // Save email
  const handleSaveEmail = useCallback(() => {
    localStorage.setItem('tsla_email', emailAddress)
    setEmailSaved(true)
    setTimeout(() => setEmailSaved(false), 3000)
  }, [emailAddress])

  // Display data: sample or live
  const displayData: ReportData | null = showSample ? SAMPLE_REPORT : reportData
  const positive = isPositiveChange(displayData?.daily_change)

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ===== HEADER ===== */}
      <header className="sticky top-0 z-40 bg-card/95 backdrop-blur-md border-b border-border/30 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FiBarChart2 className="w-6 h-6 text-primary" />
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-foreground">Tesla Stock Analysis</h1>
            <span className="px-2 py-0.5 rounded bg-primary text-primary-foreground text-xs font-sans font-bold tracking-wider">TSLA</span>
          </div>
          <div className="flex items-center gap-3">
            {/* Sample Data Toggle */}
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <span className="text-xs font-sans text-muted-foreground hidden sm:inline">Sample Data</span>
              <div
                role="switch"
                aria-checked={showSample}
                onClick={() => setShowSample(p => !p)}
                className={`relative w-10 h-5 rounded-full transition-colors duration-200 ${showSample ? 'bg-primary' : 'bg-muted'}`}
              >
                <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${showSample ? 'translate-x-5' : 'translate-x-0'}`} />
              </div>
            </label>
            <button onClick={() => setSettingsOpen(true)} className="p-2 rounded-lg hover:bg-muted transition-colors" title="Settings">
              <FiSettings className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>
        </div>
      </header>

      {/* ===== SCHEDULE STATUS BAR ===== */}
      <div className="bg-card border-b border-border/20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-sm font-sans">
            <FiClock className="w-4 h-4 text-muted-foreground" />
            <span className="text-muted-foreground">Next analysis:</span>
            <span className="font-medium">
              {schedule?.next_run_time ? formatTimestamp(schedule.next_run_time) : 'Daily at 1:00 PM IST'}
            </span>
            {schedule ? (
              <StatusBadge status={schedule.is_active ? 'Active' : 'Paused'} />
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-sans bg-muted text-muted-foreground">Loading...</span>
            )}
          </div>
          <div className="flex items-center gap-3 text-sm font-sans">
            {displayData?.delivery_timestamp && (
              <span className="text-muted-foreground">
                Last delivery: {formatTimestamp(displayData.delivery_timestamp)}
              </span>
            )}
            {displayData?.email_status && <StatusBadge status={displayData.email_status} />}
            {schedule && (
              <button
                onClick={handleToggleSchedule}
                disabled={scheduleLoading}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-sans font-medium bg-muted hover:bg-muted/70 transition-colors disabled:opacity-50"
              >
                {schedule.is_active ? <><FiPause className="w-3 h-3" /> Pause</> : <><FiPlay className="w-3 h-3" /> Resume</>}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ===== MAIN CONTENT ===== */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">

        {/* CTA + Error/Status */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <button
            onClick={handleRunAnalysis}
            disabled={loading}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-primary text-primary-foreground font-sans font-semibold text-sm shadow-md hover:shadow-lg hover:opacity-90 transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <FiRefreshCw className="w-4 h-4 animate-spin" />
                Analyzing TSLA...
              </>
            ) : (
              <>
                <FiActivity className="w-4 h-4" />
                Run Analysis Now
              </>
            )}
          </button>

          {error && (
            <div className="flex items-center gap-2 text-sm font-sans text-red-700 bg-red-50 px-3 py-2 rounded-lg border border-red-200">
              <FiAlertTriangle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}
          {statusMsg && !error && (
            <div className="flex items-center gap-2 text-sm font-sans text-green-700 bg-green-50 px-3 py-2 rounded-lg border border-green-200">
              <FiCheck className="w-4 h-4 flex-shrink-0" />
              {statusMsg}
            </div>
          )}
        </div>

        {/* ===== REPORT CONTENT ===== */}
        {displayData ? (
          <div className="space-y-6">
            {/* Price Summary */}
            <div className="bg-card rounded-xl border border-border/30 shadow-md overflow-hidden">
              <div className="px-5 py-4 border-b border-border/20 flex items-center gap-2">
                <FiDollarSign className="w-5 h-5 text-primary" />
                <h2 className="text-lg font-serif font-bold">Price Summary</h2>
                {displayData?.workflow_status && (
                  <div className="ml-auto"><StatusBadge status={displayData.workflow_status} /></div>
                )}
              </div>
              <div className="p-5">
                <div className="flex flex-col sm:flex-row items-start sm:items-end gap-4 mb-5">
                  <div>
                    <span className="text-xs font-sans uppercase tracking-wider text-muted-foreground">Current Price</span>
                    <p className="text-4xl font-serif font-bold text-foreground">{displayData?.current_price ?? '--'}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xl font-serif font-semibold ${positive ? 'text-green-700' : 'text-red-700'}`}>
                      {displayData?.daily_change ?? '--'}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-sm font-sans font-medium ${positive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {positive ? <FiTrendingUp className="w-3.5 h-3.5" /> : <FiTrendingDown className="w-3.5 h-3.5" />}
                      {displayData?.daily_change_percent ?? '--'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MetricCard label="Support" value={displayData?.support_level} />
                  <MetricCard label="Resistance" value={displayData?.resistance_level} />
                  <MetricCard label="Email Status" value={displayData?.email_status} icon={<FiMail className="w-3.5 h-3.5" />} />
                  <MetricCard label="Recipient" value={displayData?.email_recipient} icon={<FiSend className="w-3.5 h-3.5" />} />
                </div>
              </div>
            </div>

            {/* Technical Indicators */}
            <div className="bg-card rounded-xl border border-border/30 shadow-md overflow-hidden">
              <div className="px-5 py-4 border-b border-border/20 flex items-center gap-2">
                <FiBarChart2 className="w-5 h-5 text-primary" />
                <h2 className="text-lg font-serif font-bold">Technical Indicators</h2>
              </div>
              <div className="p-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                <MetricCard label="RSI (14-day)" value={displayData?.rsi_14} icon={<FiActivity className="w-3.5 h-3.5" />} />
                <MetricCard label="MACD" value={displayData?.macd} icon={<FiBarChart2 className="w-3.5 h-3.5" />} />
                <MetricCard label="SMA 50" value={displayData?.sma_50} icon={<FiTrendingUp className="w-3.5 h-3.5" />} />
                <MetricCard label="SMA 200" value={displayData?.sma_200} icon={<FiTrendingUp className="w-3.5 h-3.5" />} />
                <MetricCard label="Bollinger Upper" value={displayData?.bollinger_upper} icon={<FiChevronUp className="w-3.5 h-3.5" />} />
                <MetricCard label="Bollinger Lower" value={displayData?.bollinger_lower} icon={<FiChevronDown className="w-3.5 h-3.5" />} />
                <MetricCard label="Support Level" value={displayData?.support_level} />
                <MetricCard label="Resistance Level" value={displayData?.resistance_level} />
              </div>
            </div>

            {/* Market Sentiment */}
            <div className="bg-card rounded-xl border border-border/30 shadow-md overflow-hidden">
              <div className="px-5 py-4 border-b border-border/20 flex items-center gap-2">
                <FiActivity className="w-5 h-5 text-primary" />
                <h2 className="text-lg font-serif font-bold">Market Sentiment</h2>
              </div>
              <div className="p-5">
                <SentimentIndicator sentiment={displayData?.market_sentiment} />
              </div>
            </div>

            {/* Recent News */}
            {displayData?.recent_news && (
              <div className="bg-card rounded-xl border border-border/30 shadow-md overflow-hidden">
                <div className="px-5 py-4 border-b border-border/20 flex items-center gap-2">
                  <FiCalendar className="w-5 h-5 text-primary" />
                  <h2 className="text-lg font-serif font-bold">Recent News</h2>
                </div>
                <div className="p-5">
                  {renderMarkdown(displayData.recent_news)}
                </div>
              </div>
            )}

            {/* Research Summary */}
            {displayData?.research_summary && (
              <div className="bg-card rounded-xl border border-border/30 shadow-md overflow-hidden">
                <div className="px-5 py-4 border-b border-border/20 flex items-center gap-2">
                  <FiBarChart2 className="w-5 h-5 text-primary" />
                  <h2 className="text-lg font-serif font-bold">Research Summary</h2>
                </div>
                <div className="p-5 max-h-96 overflow-y-auto">
                  {renderMarkdown(displayData.research_summary)}
                </div>
              </div>
            )}

            {/* Delivery Info */}
            {(displayData?.delivery_timestamp || displayData?.error_message) && (
              <div className="bg-card rounded-xl border border-border/30 shadow-md overflow-hidden">
                <div className="px-5 py-4 border-b border-border/20 flex items-center gap-2">
                  <FiMail className="w-5 h-5 text-primary" />
                  <h2 className="text-lg font-serif font-bold">Email Delivery</h2>
                </div>
                <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <MetricCard label="Status" value={displayData?.email_status} icon={<FiCheck className="w-3.5 h-3.5" />} />
                  <MetricCard label="Recipient" value={displayData?.email_recipient} icon={<FiMail className="w-3.5 h-3.5" />} />
                  <MetricCard label="Delivered At" value={formatTimestamp(displayData?.delivery_timestamp)} icon={<FiClock className="w-3.5 h-3.5" />} />
                  {displayData?.error_message && (
                    <div className="sm:col-span-3 p-3 bg-red-50 rounded-lg border border-red-200 text-sm font-sans text-red-700 flex items-start gap-2">
                      <FiAlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      {displayData.error_message}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ===== EMPTY STATE ===== */
          <div className="bg-card rounded-xl border border-border/30 shadow-md p-10 text-center">
            <FiBarChart2 className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-xl font-serif font-bold mb-2">No Analysis Available Yet</h2>
            <p className="text-sm font-sans text-muted-foreground max-w-md mx-auto mb-4">
              Your first analysis will arrive at 1:00 PM IST today via the scheduled run. Click &quot;Run Analysis Now&quot; above to trigger an immediate analysis.
            </p>
            <p className="text-xs font-sans text-muted-foreground">
              Toggle &quot;Sample Data&quot; in the header to preview the dashboard with example data.
            </p>
          </div>
        )}

        {/* ===== REPORT HISTORY ===== */}
        <div className="bg-card rounded-xl border border-border/30 shadow-md overflow-hidden">
          <button
            onClick={() => setHistoryOpen(p => !p)}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/20 transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <FiCalendar className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-serif font-bold">Report History</h2>
              <span className="text-xs font-sans text-muted-foreground">({reportHistory.length} reports)</span>
            </div>
            {historyOpen ? <FiChevronUp className="w-5 h-5" /> : <FiChevronDown className="w-5 h-5" />}
          </button>
          {historyOpen && (
            <div className="px-5 pb-5 space-y-2">
              {reportHistory.length === 0 ? (
                <p className="text-sm font-sans text-muted-foreground py-4 text-center">No reports saved yet. Run an analysis to build history.</p>
              ) : (
                reportHistory.map((report, idx) => (
                  <ReportHistoryItem
                    key={`history-${idx}`}
                    report={report}
                    index={idx}
                    expanded={expandedReport === idx}
                    onToggle={() => setExpandedReport(expandedReport === idx ? null : idx)}
                  />
                ))
              )}
            </div>
          )}
        </div>

        {/* ===== SCHEDULE MANAGEMENT / EXECUTION LOGS ===== */}
        <div className="bg-card rounded-xl border border-border/30 shadow-md overflow-hidden">
          <button
            onClick={() => setLogsOpen(p => !p)}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/20 transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <FiClock className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-serif font-bold">Schedule & Execution Logs</h2>
            </div>
            {logsOpen ? <FiChevronUp className="w-5 h-5" /> : <FiChevronDown className="w-5 h-5" />}
          </button>
          {logsOpen && (
            <div className="px-5 pb-5 space-y-4">
              {/* Schedule details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <MetricCard label="Schedule" value={schedule?.cron_expression ? cronToHuman(schedule.cron_expression) + ' IST' : 'Daily at 13:00 IST'} icon={<FiCalendar className="w-3.5 h-3.5" />} />
                <MetricCard label="Status" value={schedule?.is_active ? 'Active' : schedule ? 'Paused' : 'Loading...'} icon={schedule?.is_active ? <FiPlay className="w-3.5 h-3.5" /> : <FiPause className="w-3.5 h-3.5" />} />
                <MetricCard label="Last Run" value={formatTimestamp(schedule?.last_run_at)} icon={<FiClock className="w-3.5 h-3.5" />} />
              </div>

              {/* Pause/resume + refresh */}
              <div className="flex items-center gap-2">
                {schedule && (
                  <button
                    onClick={handleToggleSchedule}
                    disabled={scheduleLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-sans font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    {schedule.is_active ? <><FiPause className="w-4 h-4" /> Pause Schedule</> : <><FiPlay className="w-4 h-4" /> Resume Schedule</>}
                  </button>
                )}
                <button
                  onClick={() => { fetchScheduleInfo(); fetchLogs(); }}
                  disabled={logsLoading || scheduleLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-sans font-medium bg-muted hover:bg-muted/70 transition-colors disabled:opacity-50"
                >
                  <FiRefreshCw className={`w-4 h-4 ${logsLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>

              {/* Logs table */}
              {executionLogs.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm font-sans">
                    <thead>
                      <tr className="border-b border-border/30">
                        <th className="text-left py-2 px-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Executed At</th>
                        <th className="text-left py-2 px-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Status</th>
                        <th className="text-left py-2 px-3 text-xs uppercase tracking-wider text-muted-foreground font-medium">Attempt</th>
                        <th className="text-left py-2 px-3 text-xs uppercase tracking-wider text-muted-foreground font-medium hidden md:table-cell">Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {executionLogs.map((log, idx) => (
                        <tr key={log?.id ?? idx} className="border-b border-border/10 hover:bg-muted/20 transition-colors">
                          <td className="py-2 px-3">{formatTimestamp(log?.executed_at)}</td>
                          <td className="py-2 px-3">
                            <StatusBadge status={log?.success ? 'Success' : 'Failed'} />
                          </td>
                          <td className="py-2 px-3">{log?.attempt ?? '--'}/{log?.max_attempts ?? '--'}</td>
                          <td className="py-2 px-3 text-xs text-muted-foreground hidden md:table-cell max-w-xs truncate">{log?.error_message ?? '--'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm font-sans text-muted-foreground text-center py-4">
                  {logsLoading ? 'Loading execution logs...' : 'No execution logs available.'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* ===== AGENT INFO ===== */}
        <div className="bg-card rounded-xl border border-border/30 shadow-md p-5">
          <h3 className="text-sm font-serif font-bold text-foreground mb-3">Agent Information</h3>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm font-sans">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${activeAgentId === AGENT_ID ? 'bg-amber-500 animate-pulse' : 'bg-green-500'}`} />
                <span className="font-medium">Tesla Analysis Coordinator</span>
                <span className="text-xs text-muted-foreground">(Manager)</span>
              </div>
              <span className="text-xs text-muted-foreground font-mono">{AGENT_ID}</span>
            </div>
            <div className="flex items-center justify-between text-sm font-sans">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500" />
                <span className="font-medium">Stock Research Agent</span>
                <span className="text-xs text-muted-foreground">(Sub-agent)</span>
              </div>
              <span className="text-xs text-muted-foreground font-mono">6992c237e9c656b13d173d8f</span>
            </div>
            <div className="flex items-center justify-between text-sm font-sans">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500" />
                <span className="font-medium">Email Report Agent</span>
                <span className="text-xs text-muted-foreground">(Sub-agent)</span>
              </div>
              <span className="text-xs text-muted-foreground font-mono">6992c25524b4dbaf00eee5a0</span>
            </div>
          </div>
        </div>
      </main>

      {/* ===== SETTINGS MODAL ===== */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        emailAddress={emailAddress}
        onEmailChange={setEmailAddress}
        onSaveEmail={handleSaveEmail}
        emailSaved={emailSaved}
        schedule={schedule}
        scheduleLoading={scheduleLoading}
        onToggleSchedule={handleToggleSchedule}
      />
    </div>
  )
}
