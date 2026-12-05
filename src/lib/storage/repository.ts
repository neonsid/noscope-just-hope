import type { Home } from '../../types'
import { supabase } from '../supabaseClient'
import { localRepository } from './local'
import { createSupabaseRepository } from './supabase'

export interface HomeRepository {
  /** Shown in the UI so it's clear where data lives. */
  label: string
  load(): Promise<Home[]>
  save(home: Home): Promise<void>
  remove(id: string): Promise<void>
}

export const repository: HomeRepository = supabase ? createSupabaseRepository(supabase) : localRepository
