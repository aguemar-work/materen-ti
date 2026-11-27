// useCrudCatalogo + useFormularioModal: Escape, clic fuera o la X de un
// formulario de catálogo ya no descartan en silencio lo escrito (F7).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia, defineStore } from 'pinia';
import { useCrudCatalogo } from '../src/composables/useCrudCatalogo.js';

beforeEach(() => {
  setActivePinia(createPinia());
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const useStoreFalso = defineStore('catalogo-descarte', {
  state: () => ({ lista: [], cargando: false }),
  actions: { async cargar() {}, async actualizar() { throw { code: '42501', message: 'permission denied' }; }, async softDelete() {} },
});

function montar() {
  return useCrudCatalogo(useStoreFalso(), {
    formVacio: () => ({ nombre: '' }),
    aForm: (i) => ({ nombre: i.nombre }),
    crear: async () => {},
    textos: { creado: 'c', actualizado: 'a', eliminado: 'e', errorCargar: 'Error' },
  });
}

describe('descarte de cambios sin guardar', () => {
  it('recién abierto y sin tocar, se puede cerrar directo', () => {
    const crud = montar();
    crud.abrirNueva();
    expect(crud.confirmarCierre()).toBe(true);
    expect(crud.confirmarDescarte.value).toBe(false);
  });

  it('con texto escrito, cerrar pide confirmación y NO cierra', () => {
    const crud = montar();
    crud.abrirNueva();
    crud.form.value.nombre = 'Sede Norte';
    expect(crud.confirmarCierre()).toBe(false);
    expect(crud.confirmarDescarte.value).toBe(true);
  });

  it('al editar, el punto de partida es el registro: cambiarlo y revertirlo no pregunta', () => {
    const crud = montar();
    crud.abrirEditar({ id: '1', nombre: 'Almacén' });
    expect(crud.confirmarCierre()).toBe(true);
    crud.form.value.nombre = 'Almacén 2';
    expect(crud.confirmarCierre()).toBe(false);
    crud.confirmarDescarte.value = false;
    crud.form.value.nombre = 'Almacén';
    expect(crud.confirmarCierre()).toBe(true);
  });

  it('reabrir el formulario toma un snapshot nuevo (no arrastra lo del anterior)', () => {
    const crud = montar();
    crud.abrirNueva();
    crud.form.value.nombre = 'Sucio';
    crud.abrirNueva();
    expect(crud.confirmarCierre()).toBe(true);
  });

  it('un error al guardar se traduce (no se muestra el texto en inglés)', async () => {
    const crud = montar();
    crud.abrirEditar({ id: '1', nombre: 'Almacén' });
    await crud.guardar();
    expect(crud.errorForm.value).toBe('No tiene permiso para esta acción.');
  });
});
