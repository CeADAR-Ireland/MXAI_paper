// src/components/RoleGuard.tsx
import { useAppSelector } from "../redux/hooks";
import { selectUserRoles } from "../redux/slices/authSlice";

interface RoleGuardProps {
  roles: string | string[];
  requireAll?: boolean;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

/**
 * Component to conditionally render content based on user roles
 *
 *
 * @param roles - Required role(s)
 * @param requireAll - If true, user must have ALL roles. If false, user needs ANY role
 * @param children - Content to render if user has required roles
 * @param fallback - Content to render if user doesn't have required roles
 */
const RoleGuard: React.FC<RoleGuardProps> = ({
  roles,
  requireAll = false,
  children,
  fallback = null,
}) => {
  const userRoles = useAppSelector(selectUserRoles);

  // Convert roles to array if single string
  const requiredRoles = Array.isArray(roles) ? roles : [roles];

  // Check if user has required roles
  const hasAccess = requireAll
    ? requiredRoles.every((role) => userRoles.includes(role))
    : requiredRoles.some((role) => userRoles.includes(role));

  return hasAccess ? <>{children}</> : <>{fallback}</>;
};

export default RoleGuard;
