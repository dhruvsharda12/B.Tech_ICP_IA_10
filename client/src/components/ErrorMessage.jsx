export default function ErrorMessage({ message }) {
  if (!message) return null;
  return <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">{message}</p>;
}
