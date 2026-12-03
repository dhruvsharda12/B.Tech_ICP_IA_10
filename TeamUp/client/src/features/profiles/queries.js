import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api.js';
import { useSession } from '../../store/session.js';
import { publicFetch, saveSession } from '../auth/queries.js';

export function useSkills(search = '') {
  return useQuery({
    queryKey: ['skills', search],
    queryFn: () => publicFetch('/skills', { query: { search } }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useMyProfile() {
  const token = useSession((s) => s.accessToken);
  return useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => api('/profile/me'),
    enabled: Boolean(token),
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api('/profile/me', { method: 'PUT', body }),
    onSuccess: (data) => {
      const token = useSession.getState().accessToken;
      if (token && data?.user) saveSession({ user: data.user, accessToken: token });
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      void queryClient.invalidateQueries({ queryKey: ['deck'] });
    },
  });
}

export function useUploadAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (image) => api('/profile/me/photo', { method: 'POST', body: { image } }),
    onSuccess: (data) => {
      const token = useSession.getState().accessToken;
      if (token && data?.user) saveSession({ user: data.user, accessToken: token });
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
    },
  });
}

export function useGithubSkillImport() {
  return useMutation({
    mutationFn: (username) => api('/profile/me/github-skills', { query: { username } }),
  });
}

export function usePublicProfile(username) {
  return useQuery({
    queryKey: ['profile', 'public', username],
    queryFn: () => publicFetch(`/users/${encodeURIComponent(username)}`),
    enabled: Boolean(username),
  });
}
