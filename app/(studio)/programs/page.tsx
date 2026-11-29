import { redirect } from 'next/navigation';
/** Programs were folded into the Practice page (the interview path is shown there in order). */
export default function Programs() {
  redirect('/practice');
}
