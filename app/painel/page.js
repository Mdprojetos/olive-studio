import Painel from './Painel';
export const metadata = { title: 'Painel · Olive Studio', robots: { index: false } };
export default function Page() {
  return <Painel url={process.env.NEXT_PUBLIC_SUPABASE_URL} chave={process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY} />;
}
