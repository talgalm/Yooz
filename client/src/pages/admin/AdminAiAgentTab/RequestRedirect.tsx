import { Navigate, useParams } from 'react-router-dom';
import { agentRequestUrl } from './agentRoutes';

export default function RequestRedirect() {
  const { id = '' } = useParams<{ id: string }>();
  return <Navigate to={agentRequestUrl(id)} replace />;
}
