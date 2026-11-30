import Reserva from './Reserva';
export const metadata = { title: 'Meu agendamento · Olive Studio', robots: { index: false } };
export default async function Page({ params }) {
  const { codigo } = await params;
  return <Reserva codigo={codigo} />;
}
