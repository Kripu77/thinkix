import { create } from 'zustand';

export const useJoined = create(() => ({ isJoined: false }));

export const setJoined = (isJoined: boolean) => useJoined.setState({ isJoined });
