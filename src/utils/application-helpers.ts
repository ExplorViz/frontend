import { Application, Class } from 'explorviz-frontend/src/utils/landscape-schemes/structure-data';
import { getSubPackagesOfPackage, packageContainsClass } from 'explorviz-frontend/src/utils/package-helpers';

export function getAllPackagesInApplication(application: Application) {
  return [...application.packages, ...application.packages.map((pckg) => getSubPackagesOfPackage(pckg)).flat()];
}

export function getAllClassesInApplication(application: Application) {
  const classes = getAllPackagesInApplication(application)
    .map((pckg) => pckg.classes)
    .flat();
  if (application.classes) {
    classes.push(...application.classes);
  }
  return classes;
}

export function applicationHasClass(application: Application, clazz: Class) {
  return application.packages.some((component) => packageContainsClass(component, clazz));
}
