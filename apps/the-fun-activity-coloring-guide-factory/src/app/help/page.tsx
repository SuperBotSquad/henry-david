import { TopBar } from "@/components/TopBar";
import { HELP_DOCUMENT } from "@/server/helpContent";

export default function HelpPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <TopBar breadcrumbs={[{ label: "Projects", href: "/" }, { label: "Help Center" }]} />
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8 space-y-8">
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{HELP_DOCUMENT.appName} — Help Center</h1>
              <p className="text-sm text-gray-600 mt-1">{HELP_DOCUMENT.tagline}</p>
            </div>
            <a
              href="/api/help"
              target="_blank"
              className="px-3 py-1.5 rounded-lg border border-gray-300 bg-gray-50 text-xs font-mono text-gray-700 hover:bg-gray-100"
            >
              GET /api/help (JSON)
            </a>
          </div>
          <div className="mt-4 p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
            {HELP_DOCUMENT.parityNote}
          </div>

          <div className="mt-5">
            <h2 className="font-bold text-sm text-gray-900 mb-2">Quick Start</h2>
            <ol className="list-decimal list-inside space-y-1.5 text-sm text-gray-700">
              {HELP_DOCUMENT.quickStart.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-bold text-gray-900">Page-by-Page Guide</h2>
          {HELP_DOCUMENT.sections.map((sec) => (
            <section key={sec.id} className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-base text-gray-900">{sec.pageName}</h3>
                <code className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-700">{sec.route}</code>
              </div>
              <p className="text-sm text-gray-600">{sec.summary}</p>
              <ul className="list-disc list-inside space-y-1 text-xs text-gray-700">
                {sec.howItWorks.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                {sec.keyControls.map((ctrl, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-gray-50 border border-gray-100 text-xs">
                    <strong className="text-gray-900">{ctrl.label}:</strong>{" "}
                    <span className="text-gray-600">{ctrl.description}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {sec.apiEndpoints.map((ep, idx) => (
                  <code key={idx} className="text-[11px] px-2 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-100">
                    {ep}
                  </code>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}

