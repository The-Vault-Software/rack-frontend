import { AlertTriangle } from 'lucide-react';

/** Shown when a page crashes. React Router already logs the error itself. */
export default function RouteErrorPage() {
  return (
    <div role="alert" className="min-h-screen flex flex-col items-center justify-center gap-4 bg-gray-50 p-6 text-center">
      <AlertTriangle className="h-12 w-12 text-amber-500" aria-hidden="true" />
      <h1 className="text-xl font-bold text-gray-900">Algo salió mal</h1>
      <p className="max-w-sm text-sm text-gray-600">
        La página tuvo un error inesperado. Recárgala para continuar. Si estás usando el traductor
        del navegador, desactívalo para este sitio.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white active:bg-blue-700 cursor-pointer"
      >
        Recargar página
      </button>
      <a href="/" className="text-sm font-medium text-blue-600">Ir al inicio</a>
    </div>
  );
}
