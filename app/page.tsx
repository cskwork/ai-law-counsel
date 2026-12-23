import { ChatApp } from '@/app/components/chat/ChatApp';
import { MAX_USER_MESSAGE_LENGTH } from '@/lib/constants';

interface HomeProps {
  searchParams: { q?: string | string[] };
}

/** /?q=질문 으로 들어오면 입력창을 채워 둔다. 링크만으로 전송하지는 않는다 */
export default function Home({ searchParams }: HomeProps) {
  const question = typeof searchParams.q === 'string'
    ? searchParams.q.trim().slice(0, MAX_USER_MESSAGE_LENGTH)
    : '';
  return <ChatApp draft={question} />;
}
