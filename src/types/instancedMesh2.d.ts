import { ThreeElement } from '@react-three/fiber';
import { InstancedMesh2 } from '@three.ez/instanced-mesh';

// `typeof InstancedMesh2` would make the element's instance an InstancedMesh2<unknown>, which is not
// an InstancedMesh2 (with its default type arguments) that refs to it are typed as.
type InstancedMesh2Constructor = new (...args: ConstructorParameters<typeof InstancedMesh2>) => InstancedMesh2;

// The components that render <instancedMesh2> register it with `extend({ InstancedMesh2 })`
declare module '@react-three/fiber' {
  interface ThreeElements {
    instancedMesh2: ThreeElement<InstancedMesh2Constructor>;
  }
}
